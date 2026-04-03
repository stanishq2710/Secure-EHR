import { useState } from 'react';
import { api } from '../api/api';
import { LogOut, Search, UploadCloud, Clock } from 'lucide-react';

const Doctor = () => {
    const [user, setUser] = useState(null);
    const [searchId, setSearchId] = useState('');
    const [patientData, setPatientData] = useState(null);
    const [uploadData, setUploadData] = useState({ pid: '', name: '', file: null });
    const [metrics, setMetrics] = useState(null);

    // Login Logic
    const [loginData, setLoginData] = useState({ id: '', pass: '' });

    const handleLogin = async () => {
        try {
            const res = await api.doctorLogin(loginData.id, loginData.pass);
            if(res.data.success) setUser({ id: loginData.id });
            else alert("Invalid ID");
        } catch { alert("Login Failed"); }
    };

    const handleSearch = async () => {
        try {
            const res = await api.fetchRecords({ patientId: searchId, requesterId: user.id, requesterRole: 'doctor' });
            setPatientData(res.data.data);
            setMetrics({ type: 'read', val: res.data.metrics.readTime });
        } catch (err) {
            alert("Access Denied or Patient Not Found");
            setPatientData(null);
        }
    };

    const handleUpload = async () => {
        const formData = new FormData();
        formData.append('file', uploadData.file);
        formData.append('patientId', uploadData.pid);
        formData.append('reportName', uploadData.name);

        const res = await api.uploadReport(formData);
        if(res.data.success) {
            setMetrics({ type: 'write', ...res.data.metrics });
            alert("Upload Successful");
            setUploadData({ pid: '', name: '', file: null });
        }
    };

    if (!user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-100">
                <div className="bg-white p-8 rounded-2xl shadow-lg w-96">
                    <h2 className="text-2xl font-bold text-center mb-6 text-gray-800">Doctor Login</h2>
                    <input className="w-full p-3 border rounded-lg mb-4" placeholder="Doctor ID" onChange={e => setLoginData({...loginData, id: e.target.value})} />
                    <input className="w-full p-3 border rounded-lg mb-4" type="password" placeholder="Password" onChange={e => setLoginData({...loginData, pass: e.target.value})} />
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
                    <button onClick={() => window.location.reload()} className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium">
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
                            <input className="flex-1 p-2 border rounded-lg" placeholder="Patient ID" onChange={e => setSearchId(e.target.value)} />
                            <button onClick={handleSearch} className="bg-purple-600 text-white px-4 rounded-lg">Search</button>
                        </div>
                        
                        {patientData && (
                            <div className="mt-4 p-4 bg-purple-50 rounded-lg">
                                <h3 className="font-bold">{patientData.name} ({patientData.age} yrs)</h3>
                                <div className="mt-2 space-y-2">
                                    {patientData.reports.map((r, i) => (
                                        <div key={i} className="flex justify-between text-sm border-b pb-1">
                                            <span>{r.reportName}</span>
                                            <a href={`http://127.0.0.1:8080/ipfs/${r.cid}`} target="_blank" className="text-blue-600">View</a>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {metrics?.type === 'read' && <p className="mt-2 text-xs text-gray-500 flex items-center gap-1"><Clock size={12}/> Fetch Time: {metrics.val}</p>}
                    </div>

                    {/* Upload Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <div className="flex items-center gap-2 mb-4 text-green-600">
                            <UploadCloud /> <h2 className="text-xl font-semibold">Upload Report</h2>
                        </div>
                        <div className="space-y-3">
                            <input className="w-full p-2 border rounded-lg" placeholder="Patient ID" value={uploadData.pid} onChange={e => setUploadData({...uploadData, pid: e.target.value})} />
                            <input className="w-full p-2 border rounded-lg" placeholder="Report Name" value={uploadData.name} onChange={e => setUploadData({...uploadData, name: e.target.value})} />
                            <input type="file" className="w-full p-2 border rounded-lg" onChange={e => setUploadData({...uploadData, file: e.target.files[0]})} />
                            <button onClick={handleUpload} className="w-full bg-green-600 text-white p-3 rounded-lg font-bold">Upload & Sign</button>
                        </div>

                        {metrics?.type === 'write' && (
                            <div className="mt-4 p-3 bg-gray-800 text-green-400 text-xs font-mono rounded-lg">
                                <p>IPFS Latency: {metrics.ipfsTime}</p>
                                <p>Blockchain Latency: {metrics.blockchainTime}</p>
                                <p className="font-bold border-t border-gray-600 mt-1 pt-1">Total: {metrics.totalTime}</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Doctor;
