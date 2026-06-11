import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const localDataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.local-data')

export function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    },
    body: JSON.stringify(body)
  }
}

export function getRequestBody(event) {
  try {
    return event.body ? JSON.parse(event.body) : {}
  } catch {
    return null
  }
}

export function getLicensePrivateKey() {
  const key = process.env.PIXWX_LICENSE_PRIVATE_KEY || ''
  if (!key.trim()) {
    throw new Error('缺少环境变量 PIXWX_LICENSE_PRIVATE_KEY')
  }
  return normalizePem(key)
}

export function getLicensePublicKey() {
  if (process.env.PIXWX_LICENSE_PUBLIC_KEY?.trim()) {
    return normalizePem(process.env.PIXWX_LICENSE_PUBLIC_KEY)
  }
  const privateKey = getLicensePrivateKey()
  return crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString()
}

export function signLicensePayload(payload) {
  const payloadJson = JSON.stringify(payload)
  const signer = crypto.createSign('RSA-SHA256')
  signer.update(payloadJson)
  signer.end()
  const signature = signer.sign(getLicensePrivateKey())
  return `${base64Url(Buffer.from(payloadJson, 'utf8'))}.${base64Url(signature)}`
}

export function verifyLicenseKey(licenseKey) {
  const normalized = String(licenseKey || '').trim()
  if (!normalized) {
    return { ok: false, message: '未填写 Pix Token' }
  }

  const parts = normalized.split('.')
  if (parts.length !== 2) {
    return { ok: false, message: 'Pix Token 格式不正确' }
  }

  try {
    const payloadJson = base64UrlDecode(parts[0]).toString('utf8')
    const signature = base64UrlDecode(parts[1])
    const payload = JSON.parse(payloadJson)

    const verifier = crypto.createVerify('RSA-SHA256')
    verifier.update(payloadJson)
    verifier.end()

    if (!verifier.verify(getLicensePublicKey(), signature)) {
      return { ok: false, message: 'Pix Token 签名无效' }
    }

    if (payload.product !== 'PixWX') {
      return { ok: false, message: 'Pix Token 不属于 PixWX' }
    }

    if (payload.exp && Date.now() > payload.exp * 1000) {
      return { ok: false, message: 'Pix Token 已过期' }
    }

    return { ok: true, payload }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error)
    }
  }
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

export async function getActivationRecord(tokenId) {
  const blobStore = await tryGetBlobStore()
  if (blobStore) {
    const stored = await blobStore.get(tokenId, { type: 'json' })
    return stored || null
  }

  const filePath = path.join(localDataDir, `${tokenId}.json`)
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function setActivationRecord(tokenId, record) {
  const blobStore = await tryGetBlobStore()
  if (blobStore) {
    await blobStore.setJSON(tokenId, record)
    return
  }

  await fs.mkdir(localDataDir, { recursive: true })
  const filePath = path.join(localDataDir, `${tokenId}.json`)
  await fs.writeFile(filePath, JSON.stringify(record, null, 2), 'utf8')
}

function base64Url(buffer) {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function base64UrlDecode(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4))
  return Buffer.from(normalized + padding, 'base64')
}

function normalizePem(value) {
  return String(value).replace(/\\n/g, '\n')
}

async function tryGetBlobStore() {
  try {
    const { getStore } = await import('@netlify/blobs')
    return getStore({
      name: 'pixwx-activations'
    })
  } catch {
    return null
  }
}
