import { useState } from 'react';
import { api } from '../api/api';
import { LogOut, FileText, Key, UserPlus } from 'lucide-react';

const Patient = () => {
    const [user, setUser] = useState(null); // Stores logged-in user data
    const [view, setView] = useState('login'); // 'login', 'register', 'dashboard'
    const [reports, setReports] = useState([]);
    
    // Form States
    const [loginData, setLoginData] = useState({ id: '', pass: '' });
    const [regData, setRegData] = useState({ id: '', name: '', age: '', pass: '' });
    const [docId, setDocId] = useState('');
    const [metrics, setMetrics] = useState(null);

    const handleLogin = async () => {
        try {
            const res = await api.patientLogin(loginData.id, loginData.pass);
            if(res.data.success) {
                setUser({ id: loginData.id, name: res.data.name });
                setView('dashboard');
                fetchReports(loginData.id);
            } else alert("Invalid Credentials");
        } catch (err) { alert("Login Failed"); }
    };

    const handleRegister = async () => {
        const res = await api.registerPatient({
            id: regData.id, name: regData.name, age: regData.age, password: regData.pass
        });
        if(res.data.success) {
            alert(`Registered! Blockchain Write Time: ${res.data.metrics.blockchainTime}`);
            setView('login');
        }
    };

    const fetchReports = async (pid) => {
        const res = await api.fetchRecords({ patientId: pid, requesterId: pid, requesterRole: 'patient' });
        setReports(res.data.data.reports || []);
    };

    const grantAccess = async () => {
        await api.grantAccess({ patientId: user.id, doctorId: docId });
        alert(`Access granted to ${docId}`);
        setDocId('');
    };

    if (view === 'dashboard') {
        return (
            <div className="min-h-screen bg-gray-50 p-8">
                <div className="max-w-4xl mx-auto">
                    <div className="flex justify-between items-center mb-8">
                        <h1 className="text-3xl font-bold text-gray-800">👋 Welcome, {user.name}</h1>
                        <button onClick={() => window.location.reload()} className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium">
                            <LogOut size={20} /> Logout
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Grant Access Card */}
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div className="flex items-center gap-2 mb-4 text-amber-600">
                                <Key /> <h2 className="text-xl font-semibold">Grant Doctor Access</h2>
                            </div>
                            <div className="flex gap-2">
                                <input 
                                    className="flex-1 p-2 border rounded-lg" 
                                    placeholder="Doctor ID (e.g. D001)"
                                    value={docId}
                                    onChange={(e) => setDocId(e.target.value)}
                                />
                                <button onClick={grantAccess} className="bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600">Authorize</button>
                            </div>
                        </div>

                        {/* Reports Card */}
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 md:col-span-2">
                            <div className="flex items-center gap-2 mb-4 text-blue-600">
                                <FileText /> <h2 className="text-xl font-semibold">Medical Records</h2>
                            </div>
                            {reports.length === 0 ? <p className="text-gray-400">No records found.</p> : (
                                <div className="space-y-3">
                                    {reports.map((r, i) => (
                                        <div key={i} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg border">
                                            <div>
                                                <p className="font-medium text-gray-800">{r.reportName}</p>
                                                <p className="text-xs text-gray-500">{r.timestamp}</p>
                                            </div>
                                            <a href={`http://127.0.0.1:8080/ipfs/${r.cid}`} target="_blank" className="text-blue-500 text-sm hover:underline">View File</a>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
            <div className="bg-white p-8 rounded-2xl shadow-lg w-96">
                <h2 className="text-2xl font-bold text-center mb-6 text-gray-800">{view === 'login' ? 'Patient Login' : 'Register'}</h2>
                
                {view === 'login' ? (
                    <div className="space-y-4">
                        <input className="w-full p-3 border rounded-lg" placeholder="Patient ID" onChange={e => setLoginData({...loginData, id: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" type="password" placeholder="Password" onChange={e => setLoginData({...loginData, pass: e.target.value})} />
                        <button onClick={handleLogin} className="w-full bg-blue-600 text-white p-3 rounded-lg font-bold hover:bg-blue-700">Login</button>
                        <p onClick={() => setView('register')} className="text-center text-sm text-blue-500 cursor-pointer mt-4">New here? Register</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <input className="w-full p-3 border rounded-lg" placeholder="Set ID (e.g. P001)" onChange={e => setRegData({...regData, id: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" placeholder="Full Name" onChange={e => setRegData({...regData, name: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" placeholder="Age" onChange={e => setRegData({...regData, age: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" type="password" placeholder="Password" onChange={e => setRegData({...regData, pass: e.target.value})} />
                        <button onClick={handleRegister} className="w-full bg-green-600 text-white p-3 rounded-lg font-bold hover:bg-green-700">Register</button>
                        <p onClick={() => setView('login')} className="text-center text-sm text-blue-500 cursor-pointer mt-4">Back to Login</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Patient;
