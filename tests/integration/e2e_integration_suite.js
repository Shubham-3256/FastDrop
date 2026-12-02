const http = require('http');
const crypto = require('crypto');

const BASE_URL = 'http://localhost:8080';
const ROOM_PIN = '842917';

async function runEndToEndIntegrationSuite() {
  console.log('🧪 Starting FastDrop End-to-End Integration Suite...');

  try {
    // 1. Health Check Test
    console.log('1. Testing GET /health...');
    const healthRes = await httpGet(`${BASE_URL}/health`);
    const healthJson = JSON.parse(healthRes.body);
    if (healthJson.status !== 'ok') throw new Error('Health check status not ok');
    console.log('   ✓ Health check passed:', healthJson);

    // 2. Real Device Registration (Receiver Mode)
    console.log('2. Testing POST /api/discovery/register...');
    const regPayload = Buffer.from(JSON.stringify({
      deviceId: 'iphone_test_01',
      deviceName: 'iPhone (Safari)',
      deviceType: 'iOS Mobile',
      pin: ROOM_PIN
    }));
    const regRes = await httpPost(`${BASE_URL}/api/discovery/register`, regPayload, 'application/json');
    const regJson = JSON.parse(regRes.body);
    if (!regJson.success) throw new Error('Device registration failed');
    console.log('   ✓ Device registration passed for:', regJson.device.deviceName);

    // 3. Real Peer Discovery Query (Sender Mode)
    console.log('3. Testing GET /api/discovery/peers...');
    const peersRes = await httpGet(`${BASE_URL}/api/discovery/peers`);
    const peersJson = JSON.parse(peersRes.body);
    const foundPeer = peersJson.peers.find(p => p.pin === ROOM_PIN);
    if (!foundPeer) throw new Error('Registered device not found in discovery list');
    console.log(`   ✓ Found real active receiver: ${foundPeer.deviceName} (PIN: ${foundPeer.pin})`);

    // 4. Pair Initiation (Sender requests pairing by PIN)
    console.log('4. Testing POST /api/pair/initiate...');
    const pairPayload = Buffer.from(JSON.stringify({
      pin: ROOM_PIN,
      senderName: 'Windows PC (Chrome)'
    }));
    const pairRes = await httpPost(`${BASE_URL}/api/pair/initiate`, pairPayload, 'application/json');
    const pairJson = JSON.parse(pairRes.body);
    if (!pairJson.success) throw new Error('Pair initiation failed: ' + pairJson.error);
    console.log('   ✓ Pair request successfully routed to:', pairJson.receiverName);

    // 5. Upload File Test
    console.log('5. Testing POST /api/upload...');
    const testPayload = Buffer.from('FASTDROP_END_TO_END_INTEGRATION_TEST_PAYLOAD_CONTENT_1234567890');
    const expectedHash = crypto.createHash('sha256').update(testPayload).digest('hex');

    const uploadRes = await httpPost(`${BASE_URL}/api/upload?pin=${ROOM_PIN}&name=integration_test.txt`, testPayload, 'application/octet-stream');
    const uploadJson = JSON.parse(uploadRes.body);

    if (!uploadJson.success || !uploadJson.file.fileId) throw new Error('Upload failed');
    if (uploadJson.file.sha256 !== expectedHash) throw new Error('SHA-256 hash mismatch during upload');
    console.log('   ✓ Upload passed. File ID:', uploadJson.file.fileId);

    // 6. Download File Test
    console.log('6. Testing GET /api/download/:fileId...');
    const downloadRes = await httpGet(`${BASE_URL}/api/download/${uploadJson.file.fileId}`);
    const downloadedHash = crypto.createHash('sha256').update(downloadRes.buffer).digest('hex');

    if (downloadedHash !== expectedHash) throw new Error('Downloaded file hash mismatch');
    console.log('   ✓ Download passed. Hash matched:', downloadedHash);

    // 7. Cleanup test device registration
    await httpPost(`${BASE_URL}/api/discovery/unregister`, Buffer.from(JSON.stringify({ deviceId: 'iphone_test_01' })), 'application/json');

    console.log('\n🎉 ALL REAL DISCOVERY, PAIRING, AND TRANSFER INTEGRATION TESTS PASSED PERFECTLY!');
  } catch (err) {
    console.error('❌ Integration Suite Failed:', err.message);
    process.exit(1);
  }
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        resolve({ statusCode: res.statusCode, body: buffer.toString('utf8'), buffer });
      });
    }).on('error', reject);
  });
}

function httpPost(url, payload, contentType = 'application/octet-stream') {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': contentType,
        'Content-Length': payload.length,
      }
    }, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        resolve({ statusCode: res.statusCode, body: buffer.toString('utf8'), buffer });
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

runEndToEndIntegrationSuite();
