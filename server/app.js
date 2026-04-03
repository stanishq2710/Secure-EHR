const _fetch = global.fetch;
if (_fetch) {
    global.fetch = (url, options) => {
        if (options && options.body && !options.duplex) {
            options.duplex = 'half';
        }
        return _fetch(url, options);
    };
}

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Gateway, Wallets } = require('fabric-network');
const path = require('path');
const fs = require('fs');
const { create } = require('ipfs-http-client');
const multer = require('multer'); 
const { performance } = require('perf_hooks');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');


const app = express();
app.use(cors());
app.use(bodyParser.json());

// --- ENCRYPTION CONFIGURATION ---
// In a real app, store this KEY in a secure .env file!
// This 32-byte key ensures AES-256 security.
const ENCRYPTION_KEY = crypto.scryptSync('secure-health-secret-key', 'salt', 32);
const IV_LENGTH = 16; // For AES, this is always 16

function encrypt(text) {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    // Return format: IV:EncryptedText
    return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift(), 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
}


// Allow the React Frontend to talk to this Backend
app.use(cors({
    origin: 'http://localhost:5173', // Vite default port
    methods: ['GET', 'POST']
}));

// UPDATED: Serve files from the new 'client' folder instead of 'public'
app.use(express.static(path.join(__dirname, '../client')));

// Setup file upload memory storage
const upload = multer({ storage: multer.memoryStorage() });

// Connect to local IPFS node
const ipfs = create({ url: 'http://127.0.0.1:5001' });

// Fabric Connection Config
const ccpPath = '/home/tanishq/fabric-samples/test-network/organizations/peerOrganizations/org1.example.com/connection-org1.json';
const walletPath = path.join(process.cwd(), 'wallet');

// HELPER: Connect to Gateway
async function getContract() {
    const ccp = JSON.parse(fs.readFileSync(ccpPath, 'utf8'));
    const wallet = await Wallets.newFileSystemWallet(walletPath);
    
    const identity = await wallet.get('appUser');
    if (!identity) {
        throw new Error('An identity for the user "appUser" does not exist in the wallet');
    }

    const gateway = new Gateway();
    await gateway.connect(ccp, { wallet, identity: 'appUser', discovery: { enabled: true, asLocalhost: true } });
    const network = await gateway.getNetwork('mychannel');
    return network.getContract('basic');
}

// === METRICS HELPER ===
const measure = async (taskName, asyncFn) => {
    const start = performance.now();
    const result = await asyncFn();
    const end = performance.now();
    return { 
        result, 
        latency: (end - start).toFixed(2) + ' ms' 
    };
};

// ==========================================
// 1. PATIENT REGISTRATION (With Metrics)
// ==========================================
app.post('/api/patient/register', async (req, res) => {
    try {
        const contract = await getContract();
        const { id, name, age, password } = req.body;
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        // Measure Blockchain Write
        const metrics = await measure('Blockchain Write', async () => {
            await contract.submitTransaction('createPatient', id, name, age, hashedPassword);
        });

        res.json({ 
            success: true, 
            message: 'Patient created successfully',
            metrics: { blockchainTime: metrics.latency } 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Old route backup (optional, redirecting to new logic)
app.post('/api/patient', async (req, res) => {
    // keeping for backward compatibility if needed, or you can delete
    res.redirect(307, '/api/patient/register');
});


// ==========================================
// 2. UPLOAD REPORT (IPFS + Blockchain Metrics) ---> Encrpyted CID hash
// ==========================================
app.post('/api/report', upload.single('file'), async (req, res) => {
    try {
        const { patientId, reportName } = req.body;
        const file = req.file;

        // 1. Upload to IPFS (Get the raw CID)
        const ipfsMetrics = await measure('IPFS Upload', async () => {
            return await ipfs.add(file.buffer);
        });
        const rawCid = ipfsMetrics.result.path;

        // 2. ENCRYPT THE CID
        // The blockchain will now store "a3f1...:8b2c..." instead of "QmXyZ..."
        const encryptedCid = encrypt(rawCid); 
        console.log(`Raw CID: ${rawCid}`);
        console.log(`Encrypted CID sent to Chain: ${encryptedCid}`);

        // 3. Measure Blockchain Write
        const contract = await getContract();
        const timestamp = new Date().toISOString();
        
        const chainMetrics = await measure('Blockchain Write', async () => {
            // We pass the ENCRYPTED CID here
            await contract.submitTransaction('addMedicalReport', patientId, encryptedCid, reportName, timestamp);
        });

        res.json({ 
            success: true,
            message: 'Report linked successfully (CID Encrypted)', 
            // We return the RAW CID to the frontend so the doctor sees it immediately
            cid: rawCid, 
            metrics: {
                ipfsTime: ipfsMetrics.latency,
                blockchainTime: chainMetrics.latency,
                totalTime: (parseFloat(ipfsMetrics.latency) + parseFloat(chainMetrics.latency)).toFixed(2) + ' ms'
            }
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

// ==========================================
// 3. FETCH RECORDS (Read Metrics + Auth)
// ==========================================
// ROUTE 3: Fetch Records (Decrypt CIDs)
app.post('/api/fetch-records', async (req, res) => {
    try {
        const { patientId, requesterId, requesterRole } = req.body;
        const contract = await getContract();

        const readMetrics = await measure('Blockchain Read', async () => {
            const result = await contract.evaluateTransaction('readPatient', patientId);
            return JSON.parse(result.toString());
        });

        let patient = readMetrics.result;

        // Permission Logic (Same as before)
        if (requesterRole === 'patient') {
            if (patientId !== requesterId) return res.status(403).json({ error: "Access Denied" });
        } else if (requesterRole === 'doctor') {
            if (!patient.authorizedDoctors.includes(requesterId)) return res.status(403).json({ error: "Access Denied" });
        }

        // --- DECRYPTION STEP ---
        // Iterate through reports and decrypt the CID for the authorized user
        if (patient.reports && patient.reports.length > 0) {
            patient.reports = patient.reports.map(report => {
                try {
                    return {
                        ...report,
                        cid: decrypt(report.cid) // Decrypts "IV:Encrypted" back to "Qm..."
                    };
                } catch (err) {
                    console.error("Decryption failed for a record:", err);
                    return report; // Return as-is if decryption fails (or handle error)
                }
            });
        }
        // -----------------------

        res.json({ 
            data: patient, 
            metrics: { readTime: readMetrics.latency } 
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==========================================
// 4. AUTHENTICATION & ACCESS
// ==========================================
app.post('/api/login', async (req, res) => {
    try {
        const { userId, password, role } = req.body;
        
        // DOCTOR LOGIN
        if (role === 'doctor') {
            if (userId.startsWith('D')) {
                return res.json({ success: true, name: "Dr. Verification" });
            } else {
                return res.json({ success: false, message: "Invalid Doctor ID" });
            }
        }

        // PATIENT LOGIN
        const contract = await getContract();
        const result = await contract.evaluateTransaction('readPatient', userId);
        const patient = JSON.parse(result.toString());
        const validPass = await bcrypt.compare(req.body.password, patient.password);
        if (validPass) {
            res.json({ success: true, name: patient.name });
        } else {
            res.json({ success: false, message: "Wrong Password" });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: "User not found" });
    }
});

app.post('/api/grant', async (req, res) => {
    try {
        const contract = await getContract();
        const { patientId, doctorId } = req.body;
        await contract.submitTransaction('grantAccess', patientId, doctorId);
        res.json({ message: `Access granted to ${doctorId}` });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(3000, () => {
    console.log('Server running on port 3000');
});
