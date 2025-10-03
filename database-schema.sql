-- Partner & Ecosystem Integration Database Schema

-- Insurance Partners
CREATE TABLE IF NOT EXISTS insurance_partners (
    id SERIAL PRIMARY KEY,
    partner_code VARCHAR(50) UNIQUE NOT NULL,
    partner_name VARCHAR(200) NOT NULL,
    partner_type VARCHAR(50), -- 'insurance', 'hmo', 'nhis'
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    api_secret VARCHAR(500),
    webhook_url VARCHAR(500),
    contact_person VARCHAR(200),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    status VARCHAR(50) DEFAULT 'active',
    integration_status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'connected', 'failed'
    last_sync TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insurance Claims
CREATE TABLE IF NOT EXISTS insurance_claims (
    id SERIAL PRIMARY KEY,
    claim_number VARCHAR(100) UNIQUE NOT NULL,
    partner_id INTEGER REFERENCES insurance_partners(id),
    hospital_id UUID REFERENCES hospitals(id),
    patient_id INTEGER,
    policy_number VARCHAR(100),
    claim_type VARCHAR(50), -- 'outpatient', 'inpatient', 'emergency', 'surgery'
    claim_amount DECIMAL(12,2),
    approved_amount DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'submitted', 'approved', 'rejected', 'paid'
    submission_date TIMESTAMP,
    approval_date TIMESTAMP,
    payment_date TIMESTAMP,
    rejection_reason TEXT,
    diagnosis_code VARCHAR(50),
    procedure_codes TEXT, -- JSON array
    supporting_documents TEXT, -- JSON array of document URLs
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Authorization Requests
CREATE TABLE IF NOT EXISTS authorization_requests (
    id SERIAL PRIMARY KEY,
    request_number VARCHAR(100) UNIQUE NOT NULL,
    partner_id INTEGER REFERENCES insurance_partners(id),
    hospital_id UUID REFERENCES hospitals(id),
    patient_id INTEGER,
    policy_number VARCHAR(100),
    service_type VARCHAR(100),
    procedure_code VARCHAR(50),
    estimated_cost DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'expired'
    authorization_code VARCHAR(100),
    valid_until DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Pharmacy Partners
CREATE TABLE IF NOT EXISTS pharmacy_partners (
    id SERIAL PRIMARY KEY,
    partner_code VARCHAR(50) UNIQUE NOT NULL,
    partner_name VARCHAR(200) NOT NULL,
    partner_type VARCHAR(50), -- 'pharmacy', 'drug_supplier'
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    contact_person VARCHAR(200),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    delivery_available BOOLEAN DEFAULT false,
    minimum_order_value DECIMAL(10,2),
    average_delivery_time INTEGER, -- in hours
    status VARCHAR(50) DEFAULT 'active',
    integration_status VARCHAR(50) DEFAULT 'pending',
    last_sync TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Drug Catalog
CREATE TABLE IF NOT EXISTS drug_catalog (
    id SERIAL PRIMARY KEY,
    partner_id INTEGER REFERENCES pharmacy_partners(id),
    drug_code VARCHAR(100),
    drug_name VARCHAR(200) NOT NULL,
    generic_name VARCHAR(200),
    brand_name VARCHAR(200),
    category VARCHAR(100),
    dosage_form VARCHAR(100),
    strength VARCHAR(100),
    unit_price DECIMAL(10,2),
    pack_size INTEGER,
    manufacturer VARCHAR(200),
    requires_prescription BOOLEAN DEFAULT true,
    in_stock BOOLEAN DEFAULT true,
    stock_quantity INTEGER,
    expiry_date DATE,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Pharmacy Orders
CREATE TABLE IF NOT EXISTS pharmacy_orders (
    id SERIAL PRIMARY KEY,
    order_number VARCHAR(100) UNIQUE NOT NULL,
    partner_id INTEGER REFERENCES pharmacy_partners(id),
    hospital_id UUID REFERENCES hospitals(id),
    order_type VARCHAR(50), -- 'regular', 'emergency', 'scheduled'
    total_amount DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expected_delivery DATE,
    actual_delivery TIMESTAMP,
    delivery_address TEXT,
    tracking_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Order Items
CREATE TABLE IF NOT EXISTS pharmacy_order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
    drug_id INTEGER REFERENCES drug_catalog(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10,2),
    total_price DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Supplier Partners
CREATE TABLE IF NOT EXISTS supplier_partners (
    id SERIAL PRIMARY KEY,
    supplier_code VARCHAR(50) UNIQUE NOT NULL,
    supplier_name VARCHAR(200) NOT NULL,
    supplier_type VARCHAR(100), -- 'medical_equipment', 'consumables', 'general_supplies'
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    contact_person VARCHAR(200),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    payment_terms VARCHAR(100),
    credit_limit DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'active',
    rating DECIMAL(3,2), -- 0-5 scale
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Supply Catalog
CREATE TABLE IF NOT EXISTS supply_catalog (
    id SERIAL PRIMARY KEY,
    supplier_id INTEGER REFERENCES supplier_partners(id),
    item_code VARCHAR(100),
    item_name VARCHAR(200) NOT NULL,
    category VARCHAR(100),
    description TEXT,
    unit_of_measure VARCHAR(50),
    unit_price DECIMAL(10,2),
    minimum_order_quantity INTEGER,
    lead_time_days INTEGER,
    in_stock BOOLEAN DEFAULT true,
    stock_quantity INTEGER,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Supply Orders
CREATE TABLE IF NOT EXISTS supply_orders (
    id SERIAL PRIMARY KEY,
    order_number VARCHAR(100) UNIQUE NOT NULL,
    supplier_id INTEGER REFERENCES supplier_partners(id),
    hospital_id UUID REFERENCES hospitals(id),
    total_amount DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending',
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expected_delivery DATE,
    actual_delivery TIMESTAMP,
    invoice_number VARCHAR(100),
    payment_status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Telemedicine Providers
CREATE TABLE IF NOT EXISTS telemedicine_providers (
    id SERIAL PRIMARY KEY,
    provider_code VARCHAR(50) UNIQUE NOT NULL,
    provider_name VARCHAR(200) NOT NULL,
    service_type VARCHAR(100), -- 'consultation', 'diagnostics', 'therapy', 'monitoring'
    specialties TEXT, -- JSON array
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    webhook_url VARCHAR(500),
    platform_url VARCHAR(500),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    consultation_fee DECIMAL(10,2),
    commission_rate DECIMAL(5,2), -- percentage
    status VARCHAR(50) DEFAULT 'active',
    integration_status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Telemedicine Sessions
CREATE TABLE IF NOT EXISTS telemedicine_sessions (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(100) UNIQUE NOT NULL,
    provider_id INTEGER REFERENCES telemedicine_providers(id),
    hospital_id UUID REFERENCES hospitals(id),
    patient_id INTEGER,
    doctor_id INTEGER,
    session_type VARCHAR(50), -- 'consultation', 'follow_up', 'emergency'
    scheduled_time TIMESTAMP,
    start_time TIMESTAMP,
    end_time TIMESTAMP,
    duration_minutes INTEGER,
    session_link VARCHAR(500),
    recording_url VARCHAR(500),
    status VARCHAR(50) DEFAULT 'scheduled', -- 'scheduled', 'in_progress', 'completed', 'cancelled'
    consultation_fee DECIMAL(10,2),
    payment_status VARCHAR(50) DEFAULT 'pending',
    diagnosis TEXT,
    prescription TEXT,
    follow_up_required BOOLEAN DEFAULT false,
    patient_rating INTEGER, -- 1-5
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Government Reporting
CREATE TABLE IF NOT EXISTS government_agencies (
    id SERIAL PRIMARY KEY,
    agency_code VARCHAR(50) UNIQUE NOT NULL,
    agency_name VARCHAR(200) NOT NULL,
    agency_type VARCHAR(100), -- 'health_ministry', 'regulatory', 'statistics', 'disease_control'
    reporting_frequency VARCHAR(50), -- 'daily', 'weekly', 'monthly', 'quarterly', 'annual'
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    sftp_host VARCHAR(200),
    sftp_username VARCHAR(100),
    sftp_password VARCHAR(500),
    contact_person VARCHAR(200),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Compliance Reports
CREATE TABLE IF NOT EXISTS compliance_reports (
    id SERIAL PRIMARY KEY,
    agency_id INTEGER REFERENCES government_agencies(id),
    hospital_id UUID REFERENCES hospitals(id),
    report_type VARCHAR(100), -- 'disease_surveillance', 'vital_statistics', 'service_delivery', 'financial'
    report_period_start DATE,
    report_period_end DATE,
    submission_deadline DATE,
    submission_date TIMESTAMP,
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'draft', 'submitted', 'accepted', 'rejected'
    report_data TEXT, -- JSON data
    file_url VARCHAR(500),
    submission_reference VARCHAR(100),
    feedback TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- NGO Partners
CREATE TABLE IF NOT EXISTS ngo_partners (
    id SERIAL PRIMARY KEY,
    ngo_code VARCHAR(50) UNIQUE NOT NULL,
    ngo_name VARCHAR(200) NOT NULL,
    focus_area VARCHAR(200), -- 'maternal_health', 'child_health', 'infectious_diseases', 'nutrition'
    funding_available DECIMAL(12,2),
    api_endpoint VARCHAR(500),
    api_key VARCHAR(500),
    contact_person VARCHAR(200),
    contact_email VARCHAR(200),
    contact_phone VARCHAR(50),
    reporting_requirements TEXT,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- NGO Programs
CREATE TABLE IF NOT EXISTS ngo_programs (
    id SERIAL PRIMARY KEY,
    ngo_id INTEGER REFERENCES ngo_partners(id),
    program_code VARCHAR(50) UNIQUE NOT NULL,
    program_name VARCHAR(200) NOT NULL,
    description TEXT,
    target_population VARCHAR(200),
    start_date DATE,
    end_date DATE,
    budget DECIMAL(12,2),
    hospitals_enrolled TEXT, -- JSON array of hospital IDs
    beneficiaries_target INTEGER,
    beneficiaries_reached INTEGER,
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Integration Logs
CREATE TABLE IF NOT EXISTS integration_logs (
    id SERIAL PRIMARY KEY,
    partner_type VARCHAR(50), -- 'insurance', 'pharmacy', 'supplier', 'telemedicine', 'government', 'ngo'
    partner_id INTEGER,
    action VARCHAR(100), -- 'claim_submission', 'order_placement', 'report_submission', etc.
    request_data TEXT,
    response_data TEXT,
    status VARCHAR(50), -- 'success', 'failure', 'timeout'
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    processing_time_ms INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- API Rate Limits
CREATE TABLE IF NOT EXISTS api_rate_limits (
    id SERIAL PRIMARY KEY,
    partner_type VARCHAR(50),
    partner_id INTEGER,
    endpoint VARCHAR(200),
    requests_per_minute INTEGER DEFAULT 60,
    requests_per_hour INTEGER DEFAULT 1000,
    requests_per_day INTEGER DEFAULT 10000,
    current_minute_count INTEGER DEFAULT 0,
    current_hour_count INTEGER DEFAULT 0,
    current_day_count INTEGER DEFAULT 0,
    last_reset_minute TIMESTAMP,
    last_reset_hour TIMESTAMP,
    last_reset_day TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_insurance_claims_partner_id ON insurance_claims(partner_id);
CREATE INDEX idx_insurance_claims_hospital_id ON insurance_claims(hospital_id);
CREATE INDEX idx_insurance_claims_status ON insurance_claims(status);
CREATE INDEX idx_pharmacy_orders_partner_id ON pharmacy_orders(partner_id);
CREATE INDEX idx_pharmacy_orders_hospital_id ON pharmacy_orders(hospital_id);
CREATE INDEX idx_telemedicine_sessions_provider_id ON telemedicine_sessions(provider_id);
CREATE INDEX idx_telemedicine_sessions_hospital_id ON telemedicine_sessions(hospital_id);
CREATE INDEX idx_compliance_reports_agency_id ON compliance_reports(agency_id);
CREATE INDEX idx_compliance_reports_hospital_id ON compliance_reports(hospital_id);
CREATE INDEX idx_integration_logs_partner_type ON integration_logs(partner_type);
CREATE INDEX idx_integration_logs_created_at ON integration_logs(created_at);
