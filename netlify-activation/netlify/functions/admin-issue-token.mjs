import { json, getRequestBody, signLicensePayload } from './_lib/license.mjs'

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

  const adminSecret = String(body.adminSecret || '').trim()
  if (!adminSecret || adminSecret !== String(process.env.PIXWX_ADMIN_SECRET || '').trim()) {
    return json(401, { success: false, message: '管理口令不正确' })
  }

  const days = Number.parseInt(String(body.days || '365'), 10)
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    product: 'PixWX',
    kind: 'bootstrap',
    licensee: String(body.licensee || 'PixWX Customer').trim() || 'PixWX Customer',
    exp: Number.isFinite(days) && days > 0 ? now + days * 24 * 60 * 60 : undefined,
    machine: String(body.machine || '').trim() || undefined,
    features: normalizeFeatures(body.features)
  }

  try {
    const pixToken = signLicensePayload(payload)
    return json(200, {
      success: true,
      message: 'Pix Token 已生成',
      pixToken,
      payload,
      expiresAt: payload.exp ? new Date(payload.exp * 1000).toLocaleString() : '永不过期'
    })
  } catch (error) {
    return json(500, {
      success: false,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}

function normalizeFeatures(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean)
  }
  return String(raw || 'reply,rpa')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}
