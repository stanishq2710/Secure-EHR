import { useState, useEffect, useRef } from 'react';
import { LogOut, Search, UploadCloud, Clock } from 'lucide-react';

const Doctor = () => {
    const [user, setUser] = useState(null);
    const [searchId, setSearchId] = useState('');
    const [patientData, setPatientData] = useState(null);
    const [uploadData, setUploadData] = useState({ pid: '', name: '', file: null });
    const [metrics, setMetrics] = useState(null);
    const fileInputRef = useRef(null);
    // Login Logic
    const [loginData, setLoginData] = useState({ id: '', pass: '' });

    // Persist login state on page refresh
    useEffect(() => {
        const token = localStorage.getItem('token');
        const role = localStorage.getItem('role');
        const id = localStorage.getItem('userId');
        
        if (token && role === 'doctor') {
            setUser({ id });
        }
    }, []);

    const handleLogin = async () => {
        try {
            const response = await fetch('http://localhost:3000/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // Make sure your doctor users are registered in MongoDB!
                body: JSON.stringify({ userId: loginData.id, password: loginData.pass })
            });
            const data = await response.json();

            if (data.success) {
                // Save JWT to LocalStorage
                localStorage.setItem('token', data.token);
                localStorage.setItem('role', data.role);
                localStorage.setItem('userId', loginData.id);
                localStorage.setItem('name', data.name);
                
                setUser({ id: loginData.id });
            } else {
                alert(data.message || "Invalid Credentials");
            }
        } catch (err) { 
            alert("Login Failed. Is the server running?"); 
        }
    };

    const handleSearch = async () => {
        const token = localStorage.getItem('token');
        try {
            const response = await fetch('http://localhost:3000/api/fetch-records', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-auth-token': token // Pass the security guard
                },
                body: JSON.stringify({ patientId: searchId })
            });
            const data = await response.json();

            if (response.ok) {
                setPatientData(data.data);
                setMetrics({ type: 'read', val: data.metrics.readTime });
            } else {
                alert(data.error || "Access Denied or Patient Not Found");
                setPatientData(null);
                setMetrics(null);
            }
        } catch (err) {
            alert("Error fetching records");
            setPatientData(null);
        }
    };

    const handleUpload = async () => {
        if (!uploadData.file || !uploadData.pid || !uploadData.name) {
            alert("Please fill all fields and select a file.");
            return;
        }

        const token = localStorage.getItem('token');
        const formData = new FormData();
        formData.append('file', uploadData.file);
        formData.append('patientId', uploadData.pid);
        formData.append('reportName', uploadData.name);

        try {
            const response = await fetch('http://localhost:3000/api/report', {
                method: 'POST',
                headers: {
                    // Do NOT set Content-Type here; browser handles the boundary for FormData automatically
                    'x-auth-token': token 
                },
                body: formData
            });
            const data = await response.json();

            if (response.ok) {
                setMetrics({ type: 'write', ...data.metrics });
                alert("Upload Successful!");
                
                // 1. Reset the React state
                setUploadData({ pid: '', name: '', file: null }); 
                
                // 2. ADD THIS: Clear the physical HTML input on the screen
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            } else {
                alert(data.error || "Upload failed");
            }
        } catch (err) {
            alert("Error uploading report");
        }
    };

    const handleLogout = () => {
        localStorage.clear();
        setUser(null);
        setPatientData(null);
        setMetrics(null);
    };

    if (!user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-100">
                <div className="bg-white p-8 rounded-2xl shadow-lg w-96">
                    <h2 className="text-2xl font-bold text-center mb-6 text-gray-800">Doctor Login</h2>
                    <input 
                        className="w-full p-3 border rounded-lg mb-4" 
                        placeholder="Doctor ID (e.g. D001)" 
                        onChange={e => setLoginData({...loginData, id: e.target.value})} 
                    />
                    <input 
                        className="w-full p-3 border rounded-lg mb-4" 
                        type="password" 
                        placeholder="Password" 
                        onChange={e => setLoginData({...loginData, pass: e.target.value})} 
                    />
                    <button onClick={handleLogin} className="w-full bg-green-600 text-white p-3 rounded-lg font-bold hover:bg-green-700">Login</button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 p-8">
            <div className="max-w-5xl mx-auto">
                <div className="flex justify-between items-center mb-8">
                    <h1 className="text-3xl font-bold text-gray-800">👨‍⚕️ Doctor Panel ({user.id})</h1>
                    <button onClick={handleLogout} className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium">
                        <LogOut size={20} /> Logout
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Search Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <div className="flex items-center gap-2 mb-4 text-purple-600">
                            <Search /> <h2 className="text-xl font-semibold">View Patient Records</h2>
                        </div>
                        <div className="flex gap-2 mb-4">
                            <input 
                                className="flex-1 p-2 border rounded-lg" 
                                placeholder="Patient ID (e.g. P001)" 
                                onChange={e => setSearchId(e.target.value)} 
                            />
                            <button onClick={handleSearch} className="bg-purple-600 text-white px-4 rounded-lg hover:bg-purple-700">Search</button>
                        </div>
                        
                        {patientData && (
                            <div className="mt-4 p-4 bg-purple-50 rounded-lg border border-purple-100">
                                <h3 className="font-bold text-purple-900">{Array.isArray(patientData.name) ? patientData.name[0]?.text : patientData.name || 'Unknown'}</h3>
                                <div className="mt-3 space-y-2">
                                    {patientData.reports && patientData.reports.length > 0 ? (
                                        patientData.reports.map((r, i) => (
                                            <div key={i} className="flex justify-between items-center text-sm border-b border-purple-200 pb-2">
                                                <div>
                                                    <span className="font-medium text-gray-800 block">{r.name}</span>
                                                    <span className="text-xs text-gray-500">{new Date(r.date).toLocaleDateString()}</span>
                                                </div>
                                                <a href={`http://127.0.0.1:8080/ipfs/${r.cid}`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">View File</a>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-sm text-gray-500">No reports available.</p>
                                    )}
                                </div>
                            </div>
                        )}
                        {metrics?.type === 'read' && <p className="mt-3 text-xs text-gray-500 flex items-center gap-1"><Clock size={12}/> Fetch Time: {metrics.val}</p>}
                    </div>

                    {/* Upload Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <div className="flex items-center gap-2 mb-4 text-green-600">
                            <UploadCloud /> <h2 className="text-xl font-semibold">Upload Report</h2>
                        </div>
                        <div className="space-y-3">
                            <input 
                                className="w-full p-2 border rounded-lg" 
                                placeholder="Patient ID (e.g. P001)" 
                                value={uploadData.pid} 
                                onChange={e => setUploadData({...uploadData, pid: e.target.value})} 
                            />
                            <input 
                                className="w-full p-2 border rounded-lg" 
                                placeholder="Report Name" 
                                value={uploadData.name} 
                                onChange={e => setUploadData({...uploadData, name: e.target.value})} 
                            />
                            <input 
                                type="file" 
                                ref={fileInputRef}
                                className="w-full p-2 border rounded-lg bg-gray-50" 
                                onChange={e => setUploadData({...uploadData, file: e.target.files[0]})} 
                            />
                            <button onClick={handleUpload} className="w-full bg-green-600 text-white p-3 rounded-lg font-bold hover:bg-green-700 transition-colors">Upload & Sign</button>
                        </div>

                        {metrics?.type === 'write' && (
                            <div className="mt-4 p-3 bg-gray-800 text-green-400 text-xs font-mono rounded-lg shadow-inner">
                                <p>IPFS Latency: {metrics.ipfsTime}</p>
                                <p>Blockchain Latency: {metrics.blockchainTime}</p>
                                <p className="font-bold border-t border-gray-600 mt-2 pt-2">Total: {metrics.totalTime}</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Doctor;