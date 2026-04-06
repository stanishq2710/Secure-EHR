import { useState, useEffect } from 'react';
import { LogOut, FileText, Key, UserPlus } from 'lucide-react';

const Patient = () => {
    const [user, setUser] = useState(null); 
    const [view, setView] = useState('login'); // 'login', 'register', 'dashboard'
    const [reports, setReports] = useState([]);
    
    // Form States
    const [loginData, setLoginData] = useState({ id: '', pass: '' });
    const [regData, setRegData] = useState({ id: '', name: '', age: '', pass: '' });
    const [docId, setDocId] = useState('');

    // Check if user is already logged in on mount
    useEffect(() => {
        const token = localStorage.getItem('token');
        const role = localStorage.getItem('role');
        const id = localStorage.getItem('userId');
        const name = localStorage.getItem('name');
        
        if (token && role === 'patient') {
            setUser({ id, name });
            setView('dashboard');
            fetchReports(id, token);
        }
    }, []);

    const handleLogin = async () => {
        try {
            const response = await fetch('http://localhost:3000/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: loginData.id, password: loginData.pass })
            });
            const data = await response.json();

            if(data.success) {
                // 1. Save JWT to LocalStorage
                localStorage.setItem('token', data.token);
                localStorage.setItem('role', data.role);
                localStorage.setItem('name', data.name);
                localStorage.setItem('userId', loginData.id);

                setUser({ id: loginData.id, name: data.name });
                setView('dashboard');
                fetchReports(loginData.id, data.token);
            } else {
                alert(data.message || "Invalid Credentials");
            }
        } catch (err) { 
            alert("Login Failed. Is the server running?"); 
        }
    };

    const handleRegister = async () => {
        try {
            const response = await fetch('http://localhost:3000/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: regData.id, 
                    name: regData.name, 
                    age: regData.age, 
                    password: regData.pass,
                    role: 'patient' // Explicitly set role for MongoDB
                })
            });
            const data = await response.json();

            if(data.success) {
                alert(`Registered Successfully!\nBlockchain Write Time: ${data.metrics?.blockchainTime || 'N/A'}`);
                setView('login');
            } else {
                alert(data.error);
            }
        } catch (err) {
            alert("Registration Failed");
        }
    };

    const fetchReports = async (pid, activeToken = null) => {
        const token = activeToken || localStorage.getItem('token');
        try {
            const response = await fetch('http://localhost:3000/api/fetch-records', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-auth-token': token // Send JWT to pass the guards
                },
                body: JSON.stringify({ patientId: pid })
            });
            const data = await response.json();
            
            if (response.ok) {
                setReports(data.data.reports || []);
            } else {
                alert(data.error || "Failed to fetch records");
            }
        } catch (err) {
            console.error("Error fetching reports", err);
        }
    };

    const grantAccess = async () => {
        const token = localStorage.getItem('token');
        try {
            const response = await fetch('http://localhost:3000/api/grant', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-auth-token': token // Send JWT to pass the guards
                },
                body: JSON.stringify({ patientId: user.id, doctorId: docId })
            });
            const data = await response.json();

            if (response.ok) {
                alert(`Access granted to ${docId}`);
                setDocId('');
            } else {
                alert(data.error);
            }
        } catch (err) {
            alert("Failed to grant access");
        }
    };

    const handleLogout = () => {
        localStorage.clear(); // Wipe the token and session data
        setUser(null);
        setView('login');
    };

    if (view === 'dashboard') {
        return (
            <div className="min-h-screen bg-gray-50 p-8">
                <div className="max-w-4xl mx-auto">
                    <div className="flex justify-between items-center mb-8">
                        <h1 className="text-3xl font-bold text-gray-800">👋 Welcome, {user.name}</h1>
                        <button onClick={handleLogout} className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium">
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
                                                {/* Notice the updated keys: r.name and r.date based on the new Smart Contract */}
                                                <p className="font-medium text-gray-800">{r.name}</p>
                                                <p className="text-xs text-gray-500">{new Date(r.date).toLocaleString()}</p>
                                            </div>
                                            <a href={`http://127.0.0.1:8080/ipfs/${r.cid}`} target="_blank" rel="noreferrer" className="text-blue-500 text-sm hover:underline">View File</a>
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
                        <input className="w-full p-3 border rounded-lg" placeholder="Patient ID (e.g. P001)" onChange={e => setLoginData({...loginData, id: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" type="password" placeholder="Password" onChange={e => setLoginData({...loginData, pass: e.target.value})} />
                        <button onClick={handleLogin} className="w-full bg-blue-600 text-white p-3 rounded-lg font-bold hover:bg-blue-700">Login</button>
                        <p onClick={() => setView('register')} className="text-center text-sm text-blue-500 cursor-pointer mt-4 hover:underline">New here? Register</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <input className="w-full p-3 border rounded-lg" placeholder="Set ID (e.g. P001)" onChange={e => setRegData({...regData, id: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" placeholder="Full Name" onChange={e => setRegData({...regData, name: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" placeholder="Age" onChange={e => setRegData({...regData, age: e.target.value})} />
                        <input className="w-full p-3 border rounded-lg" type="password" placeholder="Password" onChange={e => setRegData({...regData, pass: e.target.value})} />
                        <button onClick={handleRegister} className="w-full bg-green-600 text-white p-3 rounded-lg font-bold hover:bg-green-700">Register</button>
                        <p onClick={() => setView('login')} className="text-center text-sm text-blue-500 cursor-pointer mt-4 hover:underline">Back to Login</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Patient;