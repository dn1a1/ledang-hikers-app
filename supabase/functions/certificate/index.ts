// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  PDFDocument,
  rgb,
  StandardFonts,
} from 'https://esm.sh/pdf-lib@1.17.1'

type HikerRecord = {
  id: number | string
  name?: string | null
  full_name?: string | null
  ic?: string | null
  ic_number?: string | null
  identification_no?: string | null
  email?: string | null
  route?: string | null
  hiking_date?: string | null
  status?: string | null
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })

const requireEnv = (key: string) => {
  const value = Deno.env.get(key)

  if (!value) {
    throw new Error(`Missing backend secret: ${key}`)
  }

  return value
}

const formatHikingDate = (value?: string | null) => {
  if (!value) return 'N/A'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString('en-MY', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

const createCertificateSerial = (hikerId: number | string) => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `LEDANG-${datePart}-${String(hikerId).padStart(6, '0')}`
}

const splitLongText = (
  text: string,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  fontSize: number,
  maxWidth: number
) => {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let currentLine = ''

  words.forEach((word) => {
    const nextLine = currentLine ? `${currentLine} ${word}` : word
    const nextWidth = font.widthOfTextAtSize(nextLine, fontSize)

    if (nextWidth <= maxWidth) {
      currentLine = nextLine
      return
    }

    if (currentLine) lines.push(currentLine)
    currentLine = word
  })

  if (currentLine) lines.push(currentLine)
  return lines
}

const drawCenteredText = (
  page: ReturnType<PDFDocument['addPage']>,
  text: string,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  fontSize: number,
  y: number,
  color = rgb(0.1, 0.22, 0.14),
  maxWidth = page.getWidth() * 0.78
) => {
  const lines = splitLongText(text, font, fontSize, maxWidth)
  const lineHeight = fontSize * 1.2
  const startY = y + ((lines.length - 1) * lineHeight) / 2

  lines.forEach((line, index) => {
    const width = font.widthOfTextAtSize(line, fontSize)
    page.drawText(line, {
      x: (page.getWidth() - width) / 2,
      y: startY - index * lineHeight,
      size: fontSize,
      font,
      color,
    })
  })
}

const generateCertificatePdf = async ({
  templateUrl,
  hiker,
  serialNumber,
}: {
  templateUrl: string
  hiker: HikerRecord
  serialNumber: string
}) => {
  const templateResponse = await fetch(templateUrl)

  if (!templateResponse.ok) {
    throw new Error('Failed to load certificate template')
  }

  const templateBytes = await templateResponse.arrayBuffer()
  const pdfDoc = await PDFDocument.create()
  const templateImage = await pdfDoc.embedPng(templateBytes)
  const pageWidth = 842
  const pageHeight = (templateImage.height / templateImage.width) * pageWidth
  const page = pdfDoc.addPage([pageWidth, pageHeight])
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica)

  page.drawImage(templateImage, {
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
  })

  const name = hiker.full_name ?? hiker.name ?? 'Hiker'
  const icNumber =
    hiker.ic_number ?? hiker.identification_no ?? hiker.ic ?? 'N/A'
  const route = hiker.route ?? 'Gunung Ledang'
  const hikingDate = formatHikingDate(hiker.hiking_date)

  drawCenteredText(
    page,
    name.toUpperCase(),
    boldFont,
    34,
    pageHeight * 0.48
  )
  drawCenteredText(
    page,
    `IC / ID: ${icNumber}`,
    regularFont,
    16,
    pageHeight * 0.39
  )
  drawCenteredText(
    page,
    `Route: ${route}`,
    regularFont,
    16,
    pageHeight * 0.35
  )
  drawCenteredText(
    page,
    `Hiking Date: ${hikingDate}`,
    regularFont,
    16,
    pageHeight * 0.31
  )
  drawCenteredText(
    page,
    `Serial No: ${serialNumber}`,
    regularFont,
    12,
    pageHeight * 0.12
  )

  return {
    pdfBytes: await pdfDoc.save(),
    hikerName: name,
  }
}

const sendCertificateEmail = async ({
  to,
  hikerName,
  serialNumber,
  pdfBytes,
}: {
  to: string
  hikerName: string
  serialNumber: string
  pdfBytes: Uint8Array
}) => {
  const resendApiKey = requireEnv('RESEND_API_KEY')
  const from = requireEnv('CERTIFICATE_FROM_EMAIL')
  let binaryPdf = ''

  for (let i = 0; i < pdfBytes.length; i += 0x8000) {
    const chunk = pdfBytes.subarray(i, i + 0x8000)
    binaryPdf += String.fromCharCode(...chunk)
  }

  const pdfBase64 = btoa(binaryPdf)

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to,
      subject: 'Your Gunung Ledang Digital Certificate',
      text: [
        `Dear ${hikerName},`,
        '',
        'Congratulations on successfully completing your Gunung Ledang hike.',
        'Your official TrailGuard digital certificate is attached to this email as a PDF.',
        '',
        `Certificate Serial Number: ${serialNumber}`,
        '',
        'Thank you for hiking with Gunung Ledang / TrailGuard.',
      ].join('\n'),
      html: `
        <p>Dear ${hikerName},</p>
        <p>Congratulations on successfully completing your Gunung Ledang hike.</p>
        <p>Your official <strong>TrailGuard digital certificate</strong> is attached to this email as a PDF.</p>
        <p><strong>Certificate Serial Number:</strong> ${serialNumber}</p>
        <p>Thank you for hiking with <strong>Gunung Ledang / TrailGuard</strong>.</p>
      `,
      attachments: [
        {
          filename: `${serialNumber}.pdf`,
          content: pdfBase64,
        },
      ],
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    console.error('RESEND CERTIFICATE EMAIL ERROR:', errorText)
    throw new Error('Failed to send certificate email')
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ message: 'Method not allowed' }, 405)
  }

  try {
    const { email } = await req.json()
    const normalizedEmail = String(email ?? '').trim().toLowerCase()
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailRegex.test(normalizedEmail)) {
      return jsonResponse(
        { message: 'Please enter a valid registered email address.' },
        400
      )
    }

    const supabaseUrl = requireEnv('SUPABASE_URL')
    const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
    const templateUrl = requireEnv('CERTIFICATE_TEMPLATE_URL')
    const supabase = createClient(supabaseUrl, serviceRoleKey)

    const { data: hiker, error } = await supabase
      .from('hikers')
      .select('*')
      .eq('email', normalizedEmail)
      .maybeSingle()

    if (error) {
      console.error('CERTIFICATE HIKER LOOKUP ERROR:', error)
      return jsonResponse(
        { message: 'Unable to check certificate eligibility right now.' },
        500
      )
    }

    if (!hiker) {
      return jsonResponse(
        { message: 'No hiker found with that registered email.' },
        404
      )
    }

    const hikerRecord = hiker as HikerRecord
    const status = String(hikerRecord.status ?? '').toLowerCase()

    if (!['completed', 'checked_out'].includes(status)) {
      return jsonResponse(
        {
          message:
            'Certificate is only available after checkout is completed.',
        },
        403
      )
    }

    const serialNumber = createCertificateSerial(hikerRecord.id)
    const { pdfBytes, hikerName } = await generateCertificatePdf({
      templateUrl,
      hiker: hikerRecord,
      serialNumber,
    })

    await sendCertificateEmail({
      to: normalizedEmail,
      hikerName,
      serialNumber,
      pdfBytes,
    })

    return jsonResponse({
      message: 'Certificate has been sent to your registered email.',
      serialNumber,
    })
  } catch (error) {
    console.error('CERTIFICATE EDGE FUNCTION ERROR:', error)

    return jsonResponse(
      { message: 'Unable to generate certificate. Please try again later.' },
      500
    )
  }
})
