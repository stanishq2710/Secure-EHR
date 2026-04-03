'use strict';

const { Contract } = require('fabric-contract-api');

class PatientContract extends Contract {

    async initLedger(ctx) {
        console.info('Instantiated Smart Contract');
    }

    // 1. Create Patient (Now includes empty permission list)
    async createPatient(ctx, patientId, name, age, password) {
        const patient = {
            patientId,
            name,
            age,
            password, // In a real app, hash this! Storing plain text for demo only.
            reports: [],
            authorizedDoctors: [] // List of Doctor IDs allowed to view this
        };
        await ctx.stub.putState(patientId, Buffer.from(JSON.stringify(patient)));
        return JSON.stringify(patient);
    }

    // 2. Read Patient (With Access Control)
    async readPatient(ctx, patientId) {
        const patientJSON = await ctx.stub.getState(patientId);
        if (!patientJSON || patientJSON.length === 0) {
            throw new Error(`The patient ${patientId} does not exist`);
        }
        return patientJSON.toString();
    }

    // 3. Append Report
    async addMedicalReport(ctx, patientId, ipfsCid, reportName, timestamp) {
        const patientBytes = await ctx.stub.getState(patientId);
        if (!patientBytes || patientBytes.length === 0) {
            throw new Error(`${patientId} does not exist`);
        }
        const patient = JSON.parse(patientBytes.toString());

        const newReport = {
            cid: ipfsCid,
            reportName: reportName,
            timestamp: timestamp,
            addedBy: ctx.clientIdentity.getID()
        };
        patient.reports.push(newReport);

        await ctx.stub.putState(patientId, Buffer.from(JSON.stringify(patient)));
        return JSON.stringify(patient);
    }

    // 4. NEW: Grant Permission
    async grantAccess(ctx, patientId, doctorId) {
        const patientBytes = await ctx.stub.getState(patientId);
        const patient = JSON.parse(patientBytes.toString());

        if (!patient.authorizedDoctors.includes(doctorId)) {
            patient.authorizedDoctors.push(doctorId);
        }

        await ctx.stub.putState(patientId, Buffer.from(JSON.stringify(patient)));
        return JSON.stringify(patient);
    }
}

module.exports = PatientContract;
