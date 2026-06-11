import {
  getActivationRecord,
  getRequestBody,
  json,
  setActivationRecord,
  sha256,
  signLicensePayload,
  verifyLicenseKey
} from './_lib/license.mjs'

export default async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return json(204, {})
  }

  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, message: 'Method Not Allowed' })
  }

  const body = getRequestBody(event)
  if (!body) {
    return json(400, { success: false, message: 'JSON 格式不正确' })
  }

  const pixToken = String(body.pixToken || '').trim()
  const machineFingerprint = String(body.machineFingerprint || '').trim()

  if (!pixToken) {
    return json(400, { success: false, message: '缺少 Pix Token' })
  }
  if (!machineFingerprint) {
    return json(400, { success: false, message: '缺少机器指纹' })
  }

  const validation = verifyLicenseKey(pixToken)
  if (!validation.ok) {
    return json(400, { success: false, message: validation.message })
  }

  const payload = validation.payload
  if (payload.kind !== 'bootstrap') {
    return json(400, { success: false, message: '当前授权码不是可联网激活的 Pix Token' })
  }

  if (payload.machine && payload.machine !== machineFingerprint) {
    return json(403, { success: false, message: 'Pix Token 与当前机器指纹不匹配' })
  }

  const tokenId = sha256(pixToken)
  const existing = await getActivationRecord(tokenId)

  if (existing?.machineFingerprint && existing.machineFingerprint !== machineFingerprint) {
    return json(409, { success: false, message: '该 Pix Token 已激活到其他设备' })
  }

  if (existing?.activationKey && existing.machineFingerprint === machineFingerprint) {
    return json(200, {
      success: true,
      message: '该设备已经激活过，返回已签发的离线授权',
      activationKey: existing.activationKey,
      payload: existing.payload,
      expiresAt: existing.expiresAt
    })
  }

  try {
    const activationPayload = {
      product: 'PixWX',
      kind: 'activation',
      licensee: payload.licensee,
      exp: payload.exp,
      machine: machineFingerprint,
      features: payload.features
    }
    const activationKey = signLicensePayload(activationPayload)
    const expiresAt = activationPayload.exp
      ? new Date(activationPayload.exp * 1000).toLocaleString()
      : '永不过期'

    await setActivationRecord(tokenId, {
      machineFingerprint,
      activationKey,
      payload: activationPayload,
      expiresAt,
      activatedAt: new Date().toISOString()
    })

    return json(200, {
      success: true,
      message: '首次联网激活成功，后续可直接离线使用',
      activationKey,
      payload: activationPayload,
      expiresAt
    })
  } catch (error) {
    return json(500, {
      success: false,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
