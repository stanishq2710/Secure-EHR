import axios from 'axios';

const API_BASE = 'http://localhost:3000/api';

export const api = {
    // Auth
    patientLogin: (userId, password) => axios.post(`${API_BASE}/login`, { userId, password, role: 'patient' }),
    doctorLogin: (userId, password) => axios.post(`${API_BASE}/login`, { userId, password, role: 'doctor' }),
    
    // Patient Actions
    registerPatient: (data) => axios.post(`${API_BASE}/patient/register`, data),
    fetchRecords: (data) => axios.post(`${API_BASE}/fetch-records`, data),
    grantAccess: (data) => axios.post(`${API_BASE}/grant`, data),

    // Doctor Actions
    uploadReport: (formData) => axios.post(`${API_BASE}/report`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    })
};
