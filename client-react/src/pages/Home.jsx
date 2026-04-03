import { useNavigate } from 'react-router-dom';
import { User, Stethoscope } from 'lucide-react';

const Home = () => {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
            <h1 className="text-4xl font-bold text-slate-800 mb-10">🏥 SecureHealth EHR System</h1>
            
            <div className="flex gap-8">
                {/* Patient Card */}
                <div 
                    onClick={() => navigate('/patient')}
                    className="bg-white p-8 rounded-2xl shadow-xl hover:scale-105 transition cursor-pointer w-64 flex flex-col items-center"
                >
                    <div className="bg-blue-100 p-4 rounded-full mb-4">
                        <User size={48} className="text-blue-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-800">Patient Portal</h2>
                    <p className="text-gray-500 text-center mt-2 text-sm">View history & grant access</p>
                </div>

                {/* Doctor Card */}
                <div 
                    onClick={() => navigate('/doctor')}
                    className="bg-white p-8 rounded-2xl shadow-xl hover:scale-105 transition cursor-pointer w-64 flex flex-col items-center"
                >
                    <div className="bg-green-100 p-4 rounded-full mb-4">
                        <Stethoscope size={48} className="text-green-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-800">Doctor Panel</h2>
                    <p className="text-gray-500 text-center mt-2 text-sm">Manage records & patients</p>
                </div>
            </div>
        </div>
    );
};

export default Home;
