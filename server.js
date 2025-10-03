const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const axios = require('axios');
const cron = require('node-cron');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 9003;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// File upload configuration
const upload = multer({
    dest: 'uploads/',
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Database connection
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// ==================== INSURANCE INTEGRATIONS ====================

// Register insurance partner
app.post('/api/insurance/partners', async (req, res) => {
    try {
        const { partner_code, partner_name, partner_type, api_endpoint, api_key, api_secret, webhook_url, contact_person, contact_email, contact_phone } = req.body;
        
        const result = await pool.query(
            `INSERT INTO insurance_partners 
             (partner_code, partner_name, partner_type, api_endpoint, api_key, api_secret, webhook_url, contact_person, contact_email, contact_phone)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING *`,
            [partner_code, partner_name, partner_type, api_endpoint, api_key, api_secret, webhook_url, contact_person, contact_email, contact_phone]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error registering insurance partner:', error);
        res.status(500).json({ error: 'Failed to register partner' });
    }
});

// Get insurance partners
app.get('/api/insurance/partners', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM insurance_partners ORDER BY partner_name'
        );
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching insurance partners:', error);
        res.status(500).json({ error: 'Failed to fetch partners' });
    }
});

// Submit insurance claim
app.post('/api/insurance/claims', async (req, res) => {
    try {
        const claim = req.body;
        
        // Save claim to database
        const result = await pool.query(
            `INSERT INTO insurance_claims 
             (claim_number, partner_id, hospital_id, patient_id, policy_number, claim_type, 
              claim_amount, diagnosis_code, procedure_codes, supporting_documents, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'submitted')
             RETURNING *`,
            [claim.claim_number, claim.partner_id, claim.hospital_id, claim.patient_id,
             claim.policy_number, claim.claim_type, claim.claim_amount, claim.diagnosis_code,
             JSON.stringify(claim.procedure_codes), JSON.stringify(claim.supporting_documents)]
        );
        
        const savedClaim = result.rows[0];
        
        // Get partner details for API submission
        const partnerResult = await pool.query(
            'SELECT * FROM insurance_partners WHERE id = $1',
            [claim.partner_id]
        );
        
        if (partnerResult.rows.length > 0) {
            const partner = partnerResult.rows[0];
            
            // Submit to insurance partner API
            try {
                const response = await axios.post(
                    `${partner.api_endpoint}/claims`,
                    {
                        claim_number: savedClaim.claim_number,
                        policy_number: savedClaim.policy_number,
                        claim_amount: savedClaim.claim_amount,
                        diagnosis_code: savedClaim.diagnosis_code,
                        procedure_codes: JSON.parse(savedClaim.procedure_codes),
                        documents: JSON.parse(savedClaim.supporting_documents)
                    },
                    {
                        headers: {
                            'Authorization': `Bearer ${partner.api_key}`,
                            'Content-Type': 'application/json'
                        },
                        timeout: 30000
                    }
                );
                
                // Log successful submission
                await logIntegration('insurance', partner.id, 'claim_submission', 
                    JSON.stringify(claim), JSON.stringify(response.data), 'success');
                
            } catch (apiError) {
                console.error('Failed to submit claim to partner API:', apiError);
                await logIntegration('insurance', partner.id, 'claim_submission', 
                    JSON.stringify(claim), null, 'failure', apiError.message);
            }
        }
        
        res.status(201).json(savedClaim);
    } catch (error) {
        console.error('Error submitting claim:', error);
        res.status(500).json({ error: 'Failed to submit claim' });
    }
});

// Get insurance claims
app.get('/api/insurance/claims', async (req, res) => {
    try {
        const { hospital_id, status, partner_id } = req.query;
        let query = 'SELECT c.*, p.partner_name FROM insurance_claims c LEFT JOIN insurance_partners p ON c.partner_id = p.id WHERE 1=1';
        const params = [];
        
        if (hospital_id) {
            params.push(hospital_id);
            query += ` AND c.hospital_id = $${params.length}::uuid`;
        }
        
        if (status) {
            params.push(status);
            query += ` AND c.status = $${params.length}`;
        }
        
        if (partner_id) {
            params.push(partner_id);
            query += ` AND c.partner_id = $${params.length}`;
        }
        
        query += ' ORDER BY c.created_at DESC';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching claims:', error);
        res.status(500).json({ error: 'Failed to fetch claims' });
    }
});

// Request authorization
app.post('/api/insurance/authorization', async (req, res) => {
    try {
        const auth = req.body;
        
        const result = await pool.query(
            `INSERT INTO authorization_requests 
             (request_number, partner_id, hospital_id, patient_id, policy_number, 
              service_type, procedure_code, estimated_cost)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [auth.request_number, auth.partner_id, auth.hospital_id, auth.patient_id,
             auth.policy_number, auth.service_type, auth.procedure_code, auth.estimated_cost]
        );
        
        // Submit to insurance partner for authorization
        const partner = await pool.query(
            'SELECT * FROM insurance_partners WHERE id = $1',
            [auth.partner_id]
        );
        
        if (partner.rows.length > 0) {
            try {
                const response = await axios.post(
                    `${partner.rows[0].api_endpoint}/authorization`,
                    auth,
                    {
                        headers: {
                            'Authorization': `Bearer ${partner.rows[0].api_key}`
                        },
                        timeout: 30000
                    }
                );
                
                // Update authorization with response
                if (response.data.status === 'approved') {
                    await pool.query(
                        `UPDATE authorization_requests 
                         SET status = 'approved', authorization_code = $1, valid_until = $2 
                         WHERE id = $3`,
                        [response.data.authorization_code, response.data.valid_until, result.rows[0].id]
                    );
                }
            } catch (apiError) {
                console.error('Authorization API error:', apiError);
            }
        }
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error requesting authorization:', error);
        res.status(500).json({ error: 'Failed to request authorization' });
    }
});

// ==================== PHARMACY INTEGRATIONS ====================

// Register pharmacy partner
app.post('/api/pharmacy/partners', async (req, res) => {
    try {
        const partner = req.body;
        
        const result = await pool.query(
            `INSERT INTO pharmacy_partners 
             (partner_code, partner_name, partner_type, address, city, state, api_endpoint, 
              api_key, contact_person, contact_email, contact_phone, delivery_available, 
              minimum_order_value, average_delivery_time)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             RETURNING *`,
            [partner.partner_code, partner.partner_name, partner.partner_type, partner.address,
             partner.city, partner.state, partner.api_endpoint, partner.api_key,
             partner.contact_person, partner.contact_email, partner.contact_phone,
             partner.delivery_available, partner.minimum_order_value, partner.average_delivery_time]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error registering pharmacy partner:', error);
        res.status(500).json({ error: 'Failed to register partner' });
    }
});

// Get pharmacy partners
app.get('/api/pharmacy/partners', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM pharmacy_partners WHERE status = $1 ORDER BY partner_name',
            ['active']
        );
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching pharmacy partners:', error);
        res.status(500).json({ error: 'Failed to fetch partners' });
    }
});

// Sync drug catalog
app.post('/api/pharmacy/sync-catalog/:partnerId', async (req, res) => {
    try {
        const { partnerId } = req.params;
        
        // Get partner details
        const partner = await pool.query(
            'SELECT * FROM pharmacy_partners WHERE id = $1',
            [partnerId]
        );
        
        if (partner.rows.length === 0) {
            return res.status(404).json({ error: 'Partner not found' });
        }
        
        // Fetch catalog from partner API
        try {
            const response = await axios.get(
                `${partner.rows[0].api_endpoint}/catalog`,
                {
                    headers: {
                        'Authorization': `Bearer ${partner.rows[0].api_key}`
                    },
                    timeout: 60000
                }
            );
            
            // Update local catalog
            for (const drug of response.data.drugs) {
                await pool.query(
                    `INSERT INTO drug_catalog 
                     (partner_id, drug_code, drug_name, generic_name, brand_name, category, 
                      dosage_form, strength, unit_price, pack_size, manufacturer, 
                      requires_prescription, in_stock, stock_quantity, expiry_date)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
                     ON CONFLICT (partner_id, drug_code) 
                     DO UPDATE SET 
                        unit_price = EXCLUDED.unit_price,
                        in_stock = EXCLUDED.in_stock,
                        stock_quantity = EXCLUDED.stock_quantity,
                        last_updated = CURRENT_TIMESTAMP`,
                    [partnerId, drug.code, drug.name, drug.generic_name, drug.brand_name,
                     drug.category, drug.dosage_form, drug.strength, drug.unit_price,
                     drug.pack_size, drug.manufacturer, drug.requires_prescription,
                     drug.in_stock, drug.stock_quantity, drug.expiry_date]
                );
            }
            
            // Update last sync timestamp
            await pool.query(
                'UPDATE pharmacy_partners SET last_sync = CURRENT_TIMESTAMP WHERE id = $1',
                [partnerId]
            );
            
            res.json({ message: 'Catalog synced successfully', items_synced: response.data.drugs.length });
            
        } catch (apiError) {
            console.error('Failed to sync catalog:', apiError);
            res.status(500).json({ error: 'Failed to sync catalog' });
        }
        
    } catch (error) {
        console.error('Error syncing catalog:', error);
        res.status(500).json({ error: 'Failed to sync catalog' });
    }
});

// Search drug catalog
app.get('/api/pharmacy/drugs/search', async (req, res) => {
    try {
        const { query, category, partner_id } = req.query;
        
        let sql = `
            SELECT d.*, p.partner_name, p.delivery_available 
            FROM drug_catalog d 
            LEFT JOIN pharmacy_partners p ON d.partner_id = p.id 
            WHERE d.in_stock = true
        `;
        const params = [];
        
        if (query) {
            params.push(`%${query}%`);
            sql += ` AND (LOWER(d.drug_name) LIKE LOWER($${params.length}) 
                     OR LOWER(d.generic_name) LIKE LOWER($${params.length}))`;
        }
        
        if (category) {
            params.push(category);
            sql += ` AND d.category = $${params.length}`;
        }
        
        if (partner_id) {
            params.push(partner_id);
            sql += ` AND d.partner_id = $${params.length}`;
        }
        
        sql += ' ORDER BY d.drug_name';
        
        const result = await pool.query(sql, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error searching drugs:', error);
        res.status(500).json({ error: 'Failed to search drugs' });
    }
});

// Place pharmacy order
app.post('/api/pharmacy/orders', async (req, res) => {
    try {
        const order = req.body;
        
        // Create order
        const orderResult = await pool.query(
            `INSERT INTO pharmacy_orders 
             (order_number, partner_id, hospital_id, order_type, total_amount, 
              expected_delivery, delivery_address, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [order.order_number, order.partner_id, order.hospital_id, order.order_type,
             order.total_amount, order.expected_delivery, order.delivery_address, order.notes]
        );
        
        const createdOrder = orderResult.rows[0];
        
        // Add order items
        for (const item of order.items) {
            await pool.query(
                `INSERT INTO pharmacy_order_items 
                 (order_id, drug_id, quantity, unit_price, total_price)
                 VALUES ($1, $2, $3, $4, $5)`,
                [createdOrder.id, item.drug_id, item.quantity, item.unit_price, item.total_price]
            );
        }
        
        // Submit to pharmacy API for processing
        const partner = await pool.query(
            'SELECT * FROM pharmacy_partners WHERE id = $1',
            [order.partner_id]
        );
        
        if (partner.rows.length > 0) {
            try {
                const response = await axios.post(
                    `${partner.rows[0].api_endpoint}/orders`,
                    {
                        order_number: createdOrder.order_number,
                        items: order.items,
                        delivery_address: order.delivery_address,
                        notes: order.notes
                    },
                    {
                        headers: {
                            'Authorization': `Bearer ${partner.rows[0].api_key}`
                        },
                        timeout: 30000
                    }
                );
                
                // Update order with tracking info
                if (response.data.tracking_number) {
                    await pool.query(
                        'UPDATE pharmacy_orders SET tracking_number = $1 WHERE id = $2',
                        [response.data.tracking_number, createdOrder.id]
                    );
                }
            } catch (apiError) {
                console.error('Failed to submit order to pharmacy:', apiError);
            }
        }
        
        res.status(201).json(createdOrder);
    } catch (error) {
        console.error('Error placing pharmacy order:', error);
        res.status(500).json({ error: 'Failed to place order' });
    }
});

// ==================== TELEMEDICINE INTEGRATIONS ====================

// Register telemedicine provider
app.post('/api/telemedicine/providers', async (req, res) => {
    try {
        const provider = req.body;
        
        const result = await pool.query(
            `INSERT INTO telemedicine_providers 
             (provider_code, provider_name, service_type, specialties, api_endpoint, 
              api_key, webhook_url, platform_url, contact_email, contact_phone, 
              consultation_fee, commission_rate)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [provider.provider_code, provider.provider_name, provider.service_type,
             JSON.stringify(provider.specialties), provider.api_endpoint, provider.api_key,
             provider.webhook_url, provider.platform_url, provider.contact_email,
             provider.contact_phone, provider.consultation_fee, provider.commission_rate]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error registering telemedicine provider:', error);
        res.status(500).json({ error: 'Failed to register provider' });
    }
});

// Schedule telemedicine session
app.post('/api/telemedicine/sessions', async (req, res) => {
    try {
        const session = req.body;
        
        // Create session
        const result = await pool.query(
            `INSERT INTO telemedicine_sessions 
             (session_id, provider_id, hospital_id, patient_id, doctor_id, 
              session_type, scheduled_time, consultation_fee)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [session.session_id, session.provider_id, session.hospital_id,
             session.patient_id, session.doctor_id, session.session_type,
             session.scheduled_time, session.consultation_fee]
        );
        
        const createdSession = result.rows[0];
        
        // Get provider details and create session on their platform
        const provider = await pool.query(
            'SELECT * FROM telemedicine_providers WHERE id = $1',
            [session.provider_id]
        );
        
        if (provider.rows.length > 0) {
            try {
                const response = await axios.post(
                    `${provider.rows[0].api_endpoint}/sessions`,
                    {
                        session_id: createdSession.session_id,
                        patient_id: session.patient_id,
                        doctor_id: session.doctor_id,
                        scheduled_time: session.scheduled_time,
                        session_type: session.session_type
                    },
                    {
                        headers: {
                            'Authorization': `Bearer ${provider.rows[0].api_key}`
                        },
                        timeout: 30000
                    }
                );
                
                // Update session with platform link
                if (response.data.session_link) {
                    await pool.query(
                        'UPDATE telemedicine_sessions SET session_link = $1 WHERE id = $2',
                        [response.data.session_link, createdSession.id]
                    );
                    createdSession.session_link = response.data.session_link;
                }
            } catch (apiError) {
                console.error('Failed to create session on provider platform:', apiError);
            }
        }
        
        res.status(201).json(createdSession);
    } catch (error) {
        console.error('Error scheduling telemedicine session:', error);
        res.status(500).json({ error: 'Failed to schedule session' });
    }
});

// Get telemedicine sessions
app.get('/api/telemedicine/sessions', async (req, res) => {
    try {
        const { hospital_id, patient_id, status, date } = req.query;
        
        let query = `
            SELECT s.*, p.provider_name, p.platform_url 
            FROM telemedicine_sessions s 
            LEFT JOIN telemedicine_providers p ON s.provider_id = p.id 
            WHERE 1=1
        `;
        const params = [];
        
        if (hospital_id) {
            params.push(hospital_id);
            query += ` AND s.hospital_id = $${params.length}::uuid`;
        }
        
        if (patient_id) {
            params.push(patient_id);
            query += ` AND s.patient_id = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            query += ` AND s.status = $${params.length}`;
        }
        
        if (date) {
            params.push(date);
            query += ` AND DATE(s.scheduled_time) = $${params.length}`;
        }
        
        query += ' ORDER BY s.scheduled_time DESC';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching telemedicine sessions:', error);
        res.status(500).json({ error: 'Failed to fetch sessions' });
    }
});

// ==================== GOVERNMENT & NGO REPORTING ====================

// Register government agency
app.post('/api/government/agencies', async (req, res) => {
    try {
        const agency = req.body;
        
        const result = await pool.query(
            `INSERT INTO government_agencies 
             (agency_code, agency_name, agency_type, reporting_frequency, api_endpoint, 
              api_key, sftp_host, sftp_username, sftp_password, contact_person, 
              contact_email, contact_phone)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [agency.agency_code, agency.agency_name, agency.agency_type,
             agency.reporting_frequency, agency.api_endpoint, agency.api_key,
             agency.sftp_host, agency.sftp_username, agency.sftp_password,
             agency.contact_person, agency.contact_email, agency.contact_phone]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error registering government agency:', error);
        res.status(500).json({ error: 'Failed to register agency' });
    }
});

// Submit compliance report
app.post('/api/government/reports', upload.single('report_file'), async (req, res) => {
    try {
        const report = req.body;
        const file = req.file;
        
        let fileUrl = null;
        if (file) {
            // Move file to permanent location
            const permanentPath = path.join('uploads', 'reports', `${Date.now()}_${file.originalname}`);
            await fs.rename(file.path, permanentPath);
            fileUrl = `/uploads/reports/${path.basename(permanentPath)}`;
        }
        
        // Save report to database
        const result = await pool.query(
            `INSERT INTO compliance_reports 
             (agency_id, hospital_id, report_type, report_period_start, 
              report_period_end, submission_deadline, report_data, file_url, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'submitted')
             RETURNING *`,
            [report.agency_id, report.hospital_id, report.report_type,
             report.report_period_start, report.report_period_end,
             report.submission_deadline, report.report_data, fileUrl]
        );
        
        const savedReport = result.rows[0];
        
        // Submit to government agency
        const agency = await pool.query(
            'SELECT * FROM government_agencies WHERE id = $1',
            [report.agency_id]
        );
        
        if (agency.rows.length > 0) {
            try {
                // Determine submission method
                if (agency.rows[0].api_endpoint) {
                    // API submission
                    const response = await axios.post(
                        `${agency.rows[0].api_endpoint}/reports`,
                        {
                            report_type: report.report_type,
                            period_start: report.report_period_start,
                            period_end: report.report_period_end,
                            data: JSON.parse(report.report_data)
                        },
                        {
                            headers: {
                                'Authorization': `Bearer ${agency.rows[0].api_key}`
                            },
                            timeout: 60000
                        }
                    );
                    
                    // Update with submission reference
                    if (response.data.reference) {
                        await pool.query(
                            'UPDATE compliance_reports SET submission_reference = $1, submission_date = CURRENT_TIMESTAMP WHERE id = $2',
                            [response.data.reference, savedReport.id]
                        );
                    }
                } else if (agency.rows[0].sftp_host) {
                    // SFTP submission (would need SFTP library in production)
                    console.log('SFTP submission would be performed here');
                }
                
                await logIntegration('government', agency.rows[0].id, 'report_submission',
                    JSON.stringify(report), null, 'success');
                    
            } catch (apiError) {
                console.error('Failed to submit report to agency:', apiError);
                await logIntegration('government', agency.rows[0].id, 'report_submission',
                    JSON.stringify(report), null, 'failure', apiError.message);
            }
        }
        
        res.status(201).json(savedReport);
    } catch (error) {
        console.error('Error submitting compliance report:', error);
        res.status(500).json({ error: 'Failed to submit report' });
    }
});

// Get compliance reports
app.get('/api/government/reports', async (req, res) => {
    try {
        const { hospital_id, agency_id, status, report_type } = req.query;
        
        let query = `
            SELECT r.*, a.agency_name 
            FROM compliance_reports r 
            LEFT JOIN government_agencies a ON r.agency_id = a.id 
            WHERE 1=1
        `;
        const params = [];
        
        if (hospital_id) {
            params.push(hospital_id);
            query += ` AND r.hospital_id = $${params.length}::uuid`;
        }
        
        if (agency_id) {
            params.push(agency_id);
            query += ` AND r.agency_id = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            query += ` AND r.status = $${params.length}`;
        }
        
        if (report_type) {
            params.push(report_type);
            query += ` AND r.report_type = $${params.length}`;
        }
        
        query += ' ORDER BY r.submission_deadline ASC';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching compliance reports:', error);
        res.status(500).json({ error: 'Failed to fetch reports' });
    }
});

// Register NGO partner
app.post('/api/ngo/partners', async (req, res) => {
    try {
        const ngo = req.body;
        
        const result = await pool.query(
            `INSERT INTO ngo_partners 
             (ngo_code, ngo_name, focus_area, funding_available, api_endpoint, 
              api_key, contact_person, contact_email, contact_phone, reporting_requirements)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING *`,
            [ngo.ngo_code, ngo.ngo_name, ngo.focus_area, ngo.funding_available,
             ngo.api_endpoint, ngo.api_key, ngo.contact_person, ngo.contact_email,
             ngo.contact_phone, JSON.stringify(ngo.reporting_requirements)]
        );
        
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error registering NGO partner:', error);
        res.status(500).json({ error: 'Failed to register NGO' });
    }
});

// ==================== AUTOMATIC RESTOCK ====================

// Check inventory levels and auto-reorder
async function checkAndReorder() {
    try {
        // Get all hospitals
        const hospitals = await pool.query('SELECT id FROM hospitals WHERE status = $1', ['active']);
        
        for (const hospital of hospitals.rows) {
            // Check inventory levels (this would integrate with the main inventory system)
            // For demo, we'll simulate low stock items
            const lowStockItems = [
                { drug_name: 'Paracetamol', current_stock: 100, reorder_level: 500, reorder_quantity: 1000 },
                { drug_name: 'Amoxicillin', current_stock: 50, reorder_level: 200, reorder_quantity: 500 }
            ];
            
            for (const item of lowStockItems) {
                if (item.current_stock < item.reorder_level) {
                    // Find the drug in catalog
                    const drug = await pool.query(
                        'SELECT * FROM drug_catalog WHERE drug_name = $1 AND in_stock = true ORDER BY unit_price ASC LIMIT 1',
                        [item.drug_name]
                    );
                    
                    if (drug.rows.length > 0) {
                        // Create automatic reorder
                        const orderNumber = `AUTO-${Date.now()}`;
                        await pool.query(
                            `INSERT INTO pharmacy_orders 
                             (order_number, partner_id, hospital_id, order_type, total_amount, notes)
                             VALUES ($1, $2, $3, 'scheduled', $4, $5)`,
                            [orderNumber, drug.rows[0].partner_id, hospital.id,
                             drug.rows[0].unit_price * item.reorder_quantity,
                             `Automatic reorder: Stock below reorder level`]
                        );
                        
                        console.log(`Auto-reorder created for ${item.drug_name} at hospital ${hospital.id}`);
                    }
                }
            }
        }
    } catch (error) {
        console.error('Error in automatic reorder:', error);
    }
}

// Schedule automatic reorder check every 6 hours
cron.schedule('0 */6 * * *', checkAndReorder);

// ==================== INTEGRATION MONITORING ====================

// Log integration activity
async function logIntegration(partnerType, partnerId, action, requestData, responseData, status, errorMessage = null) {
    try {
        await pool.query(
            `INSERT INTO integration_logs 
             (partner_type, partner_id, action, request_data, response_data, status, error_message)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [partnerType, partnerId, action, requestData, responseData, status, errorMessage]
        );
    } catch (error) {
        console.error('Error logging integration:', error);
    }
}

// Get integration logs
app.get('/api/integrations/logs', async (req, res) => {
    try {
        const { partner_type, status, start_date, end_date } = req.query;
        
        let query = 'SELECT * FROM integration_logs WHERE 1=1';
        const params = [];
        
        if (partner_type) {
            params.push(partner_type);
            query += ` AND partner_type = $${params.length}`;
        }
        
        if (status) {
            params.push(status);
            query += ` AND status = $${params.length}`;
        }
        
        if (start_date) {
            params.push(start_date);
            query += ` AND created_at >= $${params.length}`;
        }
        
        if (end_date) {
            params.push(end_date);
            query += ` AND created_at <= $${params.length}`;
        }
        
        query += ' ORDER BY created_at DESC LIMIT 100';
        
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching integration logs:', error);
        res.status(500).json({ error: 'Failed to fetch logs' });
    }
});

// Get integration statistics
app.get('/api/integrations/stats', async (req, res) => {
    try {
        const stats = await pool.query(`
            SELECT 
                partner_type,
                COUNT(*) as total_requests,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful,
                SUM(CASE WHEN status = 'failure' THEN 1 ELSE 0 END) as failed,
                AVG(processing_time_ms) as avg_processing_time
            FROM integration_logs
            WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
            GROUP BY partner_type
        `);
        
        const partners = await pool.query(`
            SELECT 
                (SELECT COUNT(*) FROM insurance_partners WHERE status = 'active') as insurance_partners,
                (SELECT COUNT(*) FROM pharmacy_partners WHERE status = 'active') as pharmacy_partners,
                (SELECT COUNT(*) FROM telemedicine_providers WHERE status = 'active') as telemedicine_providers,
                (SELECT COUNT(*) FROM government_agencies WHERE status = 'active') as government_agencies,
                (SELECT COUNT(*) FROM ngo_partners WHERE status = 'active') as ngo_partners
        `);
        
        res.json({
            integration_stats: stats.rows,
            active_partners: partners.rows[0]
        });
    } catch (error) {
        console.error('Error fetching integration statistics:', error);
        res.status(500).json({ error: 'Failed to fetch statistics' });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        service: 'Partner Integration Service',
        timestamp: new Date()
    });
});

// Initialize database
async function initDatabase() {
    try {
        console.log('Initializing database schema...');
        
        // Read and execute schema
        const schema = await fs.readFile('database-schema.sql', 'utf8');
        
        // Split by table creation and execute one by one
        const statements = schema.split('CREATE TABLE')
            .filter(s => s.trim())
            .map(s => 'CREATE TABLE' + s.split(';')[0] + ';');
        
        for (const statement of statements) {
            if (statement.includes('CREATE TABLE')) {
                try {
                    await pool.query(statement);
                } catch (err) {
                    if (!err.message.includes('already exists')) {
                        console.error('Error creating table:', err.message);
                    }
                }
            }
        }
        
        // Create indexes
        const indexStatements = schema.split('CREATE INDEX')
            .filter(s => s.trim() && !s.includes('CREATE TABLE'))
            .map(s => 'CREATE INDEX' + s.split(';')[0] + ';');
        
        for (const statement of indexStatements) {
            try {
                await pool.query(statement);
            } catch (err) {
                if (!err.message.includes('already exists')) {
                    console.error('Error creating index:', err.message);
                }
            }
        }
        
        console.log('Database schema initialized');
        
        // Insert sample partners if none exist
        const partnerCheck = await pool.query('SELECT COUNT(*) FROM insurance_partners');
        if (partnerCheck.rows[0].count == 0) {
            await insertSampleData();
        }
        
    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

// Insert sample data
async function insertSampleData() {
    try {
        // Sample insurance partners
        await pool.query(`
            INSERT INTO insurance_partners (partner_code, partner_name, partner_type, api_endpoint, api_key, contact_email)
            VALUES 
            ('INS001', 'HealthGuard Insurance', 'insurance', 'https://api.healthguard.com', 'demo-key-123', 'api@healthguard.com'),
            ('HMO001', 'MediCare HMO', 'hmo', 'https://api.medicare-hmo.com', 'demo-key-456', 'integration@medicare.com'),
            ('NHIS001', 'National Health Insurance', 'nhis', 'https://api.nhis.gov.ng', 'demo-key-789', 'tech@nhis.gov.ng')
        `);
        
        // Sample pharmacy partners
        await pool.query(`
            INSERT INTO pharmacy_partners (partner_code, partner_name, partner_type, city, state, api_endpoint, api_key, delivery_available, minimum_order_value)
            VALUES 
            ('PHARM001', 'MedPlus Pharmacy', 'pharmacy', 'Lagos', 'Lagos State', 'https://api.medplus.com', 'demo-key-abc', true, 5000),
            ('PHARM002', 'HealthHub Pharmacy', 'pharmacy', 'Abuja', 'FCT', 'https://api.healthhub.com', 'demo-key-def', true, 3000)
        `);
        
        // Sample telemedicine providers
        await pool.query(`
            INSERT INTO telemedicine_providers (provider_code, provider_name, service_type, specialties, platform_url, consultation_fee, commission_rate)
            VALUES 
            ('TELE001', 'DocOnline', 'consultation', '["General Practice", "Pediatrics", "Mental Health"]', 'https://doconline.com', 2500, 15),
            ('TELE002', 'HealthConnect', 'diagnostics', '["Radiology", "Laboratory", "Cardiology"]', 'https://healthconnect.ng', 3500, 20)
        `);
        
        // Sample government agencies
        await pool.query(`
            INSERT INTO government_agencies (agency_code, agency_name, agency_type, reporting_frequency, contact_email)
            VALUES 
            ('MOH001', 'Federal Ministry of Health', 'health_ministry', 'monthly', 'reports@health.gov.ng'),
            ('NCDC001', 'Nigeria CDC', 'disease_control', 'weekly', 'surveillance@ncdc.gov.ng')
        `);
        
        console.log('Sample partner data inserted');
    } catch (error) {
        console.error('Error inserting sample data:', error);
    }
}

// Start server
const server = app.listen(PORT, () => {
    console.log(`Partner Integration Service running on port ${PORT}`);
    initDatabase();
});
