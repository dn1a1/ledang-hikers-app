type CertificateResponse = {
  message: string
  serialNumber?: string
}

const CERTIFICATE_API_URL = process.env.EXPO_PUBLIC_CERTIFICATE_API_URL
const REQUEST_TIMEOUT_MS = 15000

const resolveCertificateUrl = (): string => {
  const configuredUrl = String(CERTIFICATE_API_URL ?? "").trim()

  if (!configuredUrl) {
    throw new Error(
      "Certificate service is not configured. Restart Expo after setting EXPO_PUBLIC_CERTIFICATE_API_URL."
    )
  }

  return configuredUrl.endsWith("/api/certificate")
    ? configuredUrl
    : `${configuredUrl.replace(/\/+$/, "")}/api/certificate`
}

export const requestCertificate = async (
  email: string
): Promise<CertificateResponse> => {
  const normalizedEmail = email.trim().toLowerCase()
  const requestUrl = resolveCertificateUrl()
  const requestBody = { email: normalizedEmail }
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  console.log("CERTIFICATE REQUEST URL:", requestUrl)
  console.log("CERTIFICATE REQUEST BODY:", requestBody)

  let response: Response

  try {
    response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    })
  } catch (error) {
    clearTimeout(timeoutId)
    console.log("CERTIFICATE NETWORK FAILURE:", error)

    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Request timed out. Please try again.")
    }

    throw new Error("Connection failed. Please check your internet and try again.")
  } finally {
    clearTimeout(timeoutId)
  }

  console.log("CERTIFICATE RESPONSE STATUS:", response.status)

  const responseText = await response.text()
  console.log("CERTIFICATE RESPONSE TEXT:", responseText)

  let data: CertificateResponse | { message?: string } | null = null
  try {
    data = responseText ? JSON.parse(responseText) : null
    console.log("CERTIFICATE RESPONSE JSON:", data)
  } catch (error) {
    console.log("CERTIFICATE INVALID JSON:", error)

    if (!response.ok) {
      if (response.status === 405) {
        throw new Error("Request method not allowed. Please update the app and try again.")
      }

      throw new Error("Invalid response from certificate service.")
    }

    data = null
  }

  if (!response.ok) {
    if (response.status === 405) {
      throw new Error("Request method not allowed. Please update the app and try again.")
    }

    throw new Error(
      data?.message || "Certificate generation failed. Please try again."
    )
  }

  if (!data?.message) {
    throw new Error("Invalid response from certificate service.")
  }

  return data as CertificateResponse
}
