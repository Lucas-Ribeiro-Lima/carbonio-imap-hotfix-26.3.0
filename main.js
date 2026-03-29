const tls = require('tls')
const fs = require('fs')
const process = require('process')

const LOCAL_PORT = 9993
const REMOTE_HOST = process.env["CARBONIO_DNS"] || ""
const REMOTE_PORT = process.env["CARBONIO_IMAP_PORT"] || 993

const IS_SSL_DISABLED = process.env["IS_SSL_DISABLED"] === "true"
const SSL_KEY_PATH = process.env["SSL_KEY_PATH"] || ""
const SSL_CERT_PATH = process.env["SSL_CERT_PATH"] || ""

if (!IS_SSL_DISABLED && (!SSL_KEY_PATH || !SSL_CERT_PATH)) {
  throw new Error("SSL enabled but IMAP_SSL_KEY_PATH or IMAP_SSL_CERT_PATH is missing")
}

if (!IS_SSL_DISABLED) {
  if (!fs.existsSync(SSL_KEY_PATH) || !fs.existsSync(SSL_CERT_PATH)) {
    throw new Error("SSL files not found");
  }
}

let options = {}
if (!IS_SSL_DISABLED) {
  options = {
    key: fs.readFileSync(SSL_KEY_PATH),
    cert: fs.readFileSync(SSL_CERT_PATH)
  }
}

const server = tls.createServer(options, (clientSocket) => {
  console.log('Incoming connection...')

  const serverSocket = tls.connect({
    host: REMOTE_HOST,
    port: REMOTE_PORT,
  }, () => {
    console.log('Proxing to carbonio')
  })

  let client_sequence = 0
  clientSocket.on('data', (data) => {
    let text = data.toString()

    console.log(`CLIENT: (${client_sequence}) ${text}`)
    match = text.match(
      /(.*NAMESPACE)\s*(.*RETURN\s*\(STATUS.*\)\s*)(\s*SPECIAL-USE\s*)\)/,
    )

    if (match) {
      let first_cmd = match[1].trim() + "\r\n"
      console.log(`CLIENT-FORMATTED: (${client_sequence}) ${first_cmd}`)
      serverSocket.write(first_cmd)

      let second_cmd = match[2].trim() + ")\r\n"
      console.log(`CLIENT-FORMATTED: (${client_sequence++}) ${second_cmd}`)
      serverSocket.write(second_cmd)

    } else serverSocket.write(data)
  })

  let server_sequence = 0
  serverSocket.on('data', (data) => {
    console.log(`SERVER: (${server_sequence++}) ${data.toString()}`)
    clientSocket.write(data)
  })

  // Fechamento de sockets
  clientSocket.on('close', () => {
    serverSocket.end()
    console.log('Connection closed')
  })

  serverSocket.on('close', () => {
    clientSocket.end()
    console.log('Carbonio connection closed')
  })

  clientSocket.on('error', (err) => console.error('Client error', err))
  serverSocket.on('error', (err) => console.error('Server error', err))
})

server.listen(LOCAL_PORT, () => {
  console.log(`Proxy IMAP running in localhost:${LOCAL_PORT}`)
  console.log(`Forwarding to ${REMOTE_HOST}:${REMOTE_PORT}`)
})
