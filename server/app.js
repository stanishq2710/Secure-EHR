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
const jwt = require('jsonwebtoken');

// Import Custom Modules
const auth = require('./middleware/auth.js');
const connectDB = require('./db');
const User = require('./models/User.js');

const app = express();
app.use(cors({
    origin: 'http://localhost:5173', 
    methods: ['GET', 'POST']
}));
app.use(bodyParser.json());
//app.use(express.static(path.join(__dirname, '../client')));

// Initialize MongoDB Connection (Off-chain DB)
connectDB();

// --- ENCRYPTION CONFIGURATION ---
const ENCRYPTION_KEY = crypto.scryptSync('secure-health-secret-key', 'salt', 32);
const IV_LENGTH = 16; 

function encrypt(text) {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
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

// Setup IPFS & Multer
const upload = multer({ storage: multer.memoryStorage() });
const ipfs = create({ url: 'http://127.0.0.1:5001' });

// Fabric Connection Config
const ccpPath = '/Users/tanishq.singh/Documents/personal/fabric-workspace/fabric-samples/test-network/organizations/peerOrganizations/org1.example.com/connection-org1.json';
const walletPath = path.join(process.cwd(), 'wallet');

// HELPER: Connect to Gateway (Now uses dynamic Identity!)
// Defaults to 'appUser' if no ID is passed, so it doesn't break your existing setup
async function getContract(fabricEnrollmentId = 'appUser') {
    const ccp = JSON.parse(fs.readFileSync(ccpPath, 'utf8'));
    const wallet = await Wallets.newFileSystemWallet(walletPath);
    
    let identity = await wallet.get(fabricEnrollmentId);
    
    // Fallback logic for development: if dynamic wallet doesn't exist, use default appUser
    if (!identity) {
        console.warn(`Wallet ${fabricEnrollmentId} not found, falling back to appUser`);
        identity = await wallet.get('appUser');
        fabricEnrollmentId = 'appUser';
    }

    if (!identity) throw new Error('An identity for the user does not exist in the wallet');

    const gateway = new Gateway();
    await gateway.connect(ccp, { wallet, identity: fabricEnrollmentId, discovery: { enabled: true, asLocalhost: true } });
    const network = await gateway.getNetwork('mychannel');
    return network.getContract('basic');
}

// === METRICS HELPER ===
const measure = async (taskName, asyncFn) => {
    const start = performance.now();
    const result = await asyncFn();
    const end = performance.now();
    return { result, latency: (end - start).toFixed(2) + ' ms' };
};


// ==========================================
// 1. REGISTRATION (Hybrid: Mongo + Fabric)
// ==========================================
app.post('/api/register', async (req, res) => {
    try {
        const { id, name, age, password, role } = req.body; // Assume frontend sends role ('patient' or 'doctor')

        // 1. Check MongoDB if user exists
        let user = await User.findOne({ userId: id });
        if (user) return res.status(400).json({ error: 'User already exists' });

        // 2. Hash Password for Off-Chain storage
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 3. Save to MongoDB
        user = new User({
            userId: id,
            name: name,
            password: hashedPassword,
            role: role || 'patient', // default to patient if not provided
            fabricEnrollmentId: 'appUser' // Placeholder for dynamic wallet IDs later
        });
        await user.save();

        // 4. If Patient, create record on Blockchain
        let blockchainTime = "0 ms";
        if (user.role === 'patient') {
            const contract = await getContract();
            
            // --- THE HL7 FHIR STANDARD FORMAT ---
            // Instead of a flat object, we format it to global medical standards
            const fhirPayload = {
                resourceType: "Patient",
                id: id,
                active: true,
                name: [{
                    use: "official",
                    text: name
                }],
                birthDate: age, // Simplified for this project
                reports: [],
                authorizedDoctors: []
            };

            const metrics = await measure('Blockchain Write', async () => {
                // --- TRANSIENT DATA SUBMISSION ---
                // We DO NOT pass the data as arguments. We attach it as a hidden transient buffer.
                const transaction = contract.createTransaction('createPatient');
                
                const transientData = {
                    patientData: Buffer.from(JSON.stringify(fhirPayload))
                };
                
                transaction.setTransient(transientData);
                await transaction.submit();
            });
            blockchainTime = metrics.latency;
        }

        res.status(201).json({ 
            success: true, 
            message: 'User registered successfully',
            metrics: { blockchainTime } 
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/patient/register', (req, res) => { res.redirect(307, '/api/register'); });


// ==========================================
// 2. LOGIN (Off-Chain MongoDB Auth)
// ==========================================
app.post('/api/login', async (req, res) => {
    try {
        const { userId, password } = req.body;

        // 1. Verify user in MongoDB
        const user = await User.findOne({ userId });
        if (!user) return res.status(400).json({ success: false, message: 'Invalid Credentials' });

        // 2. Check Password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ success: false, message: 'Invalid Credentials' });

        // 3. Generate JWT Token
        const payload = {
            user: {
                id: user.userId,
                role: user.role,
                fabricId: user.fabricEnrollmentId 
            }
        };

        jwt.sign(payload, 'your_super_secret_jwt_key', { expiresIn: '2h' }, (err, token) => {
            if (err) throw err;
            res.json({ success: true, token, role: user.role, name: user.name });
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
});

// ==========================================
// 3. UPLOAD REPORT (Protected + Transient Data)
// ==========================================
app.post('/api/report', [auth, upload.single('file')], async (req, res) => {
    try {
        const { patientId, reportName } = req.body;
        const file = req.file;
        
        // Extract dynamically from JWT Auth Middleware
        const requesterFabricId = req.user.fabricId; 

        // 1. IPFS Upload
        const ipfsMetrics = await measure('IPFS Upload', async () => {
            return await ipfs.add(file.buffer);
        });
        const rawCid = ipfsMetrics.result.path;

        // 2. Encrypt CID
        const encryptedCid = encrypt(rawCid); 

        // 3. Blockchain Write (Using Transient Data & PDC)
        const contract = await getContract(requesterFabricId);
        const timestamp = new Date().toISOString();
        
        // Create the Transient Payload
        const transientPayload = {
            patientId: patientId,
            reportName: reportName,
            encryptedCid: encryptedCid,
            timestamp: timestamp
        };

        const chainMetrics = await measure('Blockchain Write', async () => {
            // We use 'createTransaction' instead of 'submitTransaction' so we can attach hidden data
            const transaction = contract.createTransaction('addMedicalReport');
            
            const transientData = {
                reportData: Buffer.from(JSON.stringify(transientPayload))
            };
            
            transaction.setTransient(transientData);
            await transaction.submit();
        });

        res.json({ 
            success: true,
            message: 'Report linked successfully (Zero-Knowledge Main Ledger)', 
            cid: rawCid, 
            metrics: {
                ipfsTime: ipfsMetrics.latency,
                blockchainTime: chainMetrics.latency,
                totalTime: (parseFloat(ipfsMetrics.latency) + parseFloat(chainMetrics.latency)).toFixed(2) + ' ms'
            }
        });
    } catch (error) {
        console.error("Upload Error:", error);
        res.status(500).json({ error: error.message });
    }
});


// ==========================================
// 4. FETCH RECORDS (Protected Route)
// ==========================================
app.post('/api/fetch-records', auth, async (req, res) => {
    try {
        const { patientId } = req.body;
        
        // Get requester data from JWT
        const requesterId = req.user.id;
        const requesterRole = req.user.role;
        const requesterFabricId = req.user.fabricId;

        const contract = await getContract(requesterFabricId);

        const readMetrics = await measure('Blockchain Read', async () => {
            const result = await contract.evaluateTransaction('readPatient', patientId);
            return JSON.parse(result.toString());
        });

        let patient = readMetrics.result;

        // Permission Logic
        if (requesterRole === 'patient' && patientId !== requesterId) {
            return res.status(403).json({ error: "Access Denied" });
        } else if (requesterRole === 'doctor' && !patient.authorizedDoctors.includes(requesterId)) {
            return res.status(403).json({ error: "Access Denied" });
        }

        // Decryption Step
        if (patient.reports && patient.reports.length > 0) {
            patient.reports = patient.reports.map(report => {
                try {
                    return { ...report, cid: decrypt(report.cid) };
                } catch (err) {
                    console.error("Decryption failed for a record:", err);
                    return report; 
                }
            });
        }

        res.json({ data: patient, metrics: { readTime: readMetrics.latency } });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


// ==========================================
// 5. GRANT ACCESS (Protected Route)
// ==========================================
app.post('/api/grant', auth, async (req, res) => {
    try {
        const requesterFabricId = req.user.fabricId;
        const contract = await getContract(requesterFabricId);
        
        const { patientId, doctorId } = req.body;
        
        // Extra Security: Ensure only the patient can grant access to their own ID
        if (req.user.role === 'patient' && req.user.id !== patientId) {
             return res.status(403).json({ error: "You can only modify your own records." });
        }

        await contract.submitTransaction('grantAccess', patientId, doctorId);
        res.json({ message: `Access granted to ${doctorId}` });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


app.listen(3000, () => {
    console.log('⚡ Server running on port 3000');
});