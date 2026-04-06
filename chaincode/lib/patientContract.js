'use strict';

const { Contract } = require('fabric-contract-api');

class PatientContract extends Contract {

    async initLedger(ctx) {
        console.info('Instantiated Smart Contract');
    }

    // 1. CREATE PATIENT (Using Transient Data & FHIR Standard)
    async createPatient(ctx) {
        // Retrieve transient data (Hidden from the main ledger)
        const transientMap = ctx.stub.getTransient();
        
        if (!transientMap.has('patientData')) {
            throw new Error('The transient field "patientData" is required');
        }

        // Convert the transient data bytes back into a JSON string
        const fhirDataString = transientMap.get('patientData').toString('utf8');
        const fhirData = JSON.parse(fhirDataString);
        
        // Extract the ID from the FHIR JSON
        const patientId = fhirData.id;

        // Check if patient already exists in the private database
        const existingPatient = await ctx.stub.getPrivateData('patientPrivateCollection', patientId);
        if (existingPatient && existingPatient.length > 0) {
            throw new Error(`Patient ${patientId} already exists in the private collection`);
        }

        // Save the FHIR object to the Private Data Collection (PDC)
        await ctx.stub.putPrivateData('patientPrivateCollection', patientId, Buffer.from(fhirDataString));
        
        return `SUCCESS: Patient ${patientId} securely stored in PDC.`;
    }

    // 2. READ PATIENT (From Private Collection)
    async readPatient(ctx, patientId) {
        // Fetch from PDC instead of the public World State
        const patientBytes = await ctx.stub.getPrivateData('patientPrivateCollection', patientId);
        
        if (!patientBytes || patientBytes.length === 0) {
            throw new Error(`Patient ${patientId} does not exist or you do not have permission to view them`);
        }
        
        return patientBytes.toString('utf8');
    }

    // 3. ADD MEDICAL REPORT (Using PDC & Transient Data)
    async addMedicalReport(ctx) {
        // Retrieve the hidden transient data
        const transientMap = ctx.stub.getTransient();
        
        if (!transientMap.has('reportData')) {
            throw new Error('The transient field "reportData" is required');
        }

        // Parse the incoming report payload
        const reportDataString = transientMap.get('reportData').toString('utf8');
        const reportData = JSON.parse(reportDataString);
        
        const patientId = reportData.patientId;

        // Fetch existing patient from the Private Database
        const patientBytes = await ctx.stub.getPrivateData('patientPrivateCollection', patientId);
        if (!patientBytes || patientBytes.length === 0) {
            throw new Error(`Patient ${patientId} does not exist in the private collection.`);
        }

        const patient = JSON.parse(patientBytes.toString('utf8'));

        // Create the new report object
        const newReport = {
            id: ctx.stub.getTxID(), // Use the Fabric Transaction ID as a unique report ID
            name: reportData.reportName,
            cid: reportData.encryptedCid,
            date: reportData.timestamp
        };

        // Append to the patient's FHIR report array
        patient.reports.push(newReport);

        // Save the updated patient object back to the Private Database
        await ctx.stub.putPrivateData('patientPrivateCollection', patientId, Buffer.from(JSON.stringify(patient)));
        
        return `SUCCESS: Report added to Patient ${patientId} securely in PDC.`;
    }

    // 4. NEW: Grant Permission
    async grantAccess(ctx, patientId, doctorId) {
        // 1. Fetch from the Private Data Collection, NOT the public state
        const patientBytes = await ctx.stub.getPrivateData('patientPrivateCollection', patientId);
        
        if (!patientBytes || patientBytes.length === 0) {
            throw new Error(`Patient ${patientId} does not exist in the private collection.`);
        }

        const patient = JSON.parse(patientBytes.toString('utf8'));

        // 2. Add the doctor if they aren't already authorized
        if (!patient.authorizedDoctors.includes(doctorId)) {
            patient.authorizedDoctors.push(doctorId);
        }

        // 3. Save it back to the Private Data Collection
        await ctx.stub.putPrivateData('patientPrivateCollection', patientId, Buffer.from(JSON.stringify(patient)));
        
        return `SUCCESS: Doctor ${doctorId} granted access to Patient ${patientId}.`;
    }
}

module.exports = PatientContract;
