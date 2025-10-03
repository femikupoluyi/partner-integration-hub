# Partner & Ecosystem Integration Hub

Comprehensive integration platform for connecting hospitals with insurance providers, pharmacies, telemedicine services, and government agencies.

## Features

### 🏥 Insurance & HMO Integration
- Claims submission and tracking
- Authorization requests
- Policy verification
- Real-time claim status updates
- Support for multiple insurance partners (Insurance, HMO, NHIS)

### 💊 Pharmacy & Supplier Integration  
- Drug catalog synchronization
- Automated reordering system
- Real-time stock availability
- Order tracking and delivery management
- Multiple pharmacy partner support

### 📹 Telemedicine Integration
- Session scheduling and management
- Platform integration for video consultations
- Consultation fee processing
- Session recording and notes
- Multi-provider support

### 🏛️ Government & NGO Reporting
- Automated compliance reporting
- Disease surveillance data submission
- Vital statistics reporting
- NGO program tracking
- Multiple submission methods (API, SFTP)

### 📊 Integration Monitoring
- Real-time integration logs
- Success/failure tracking
- Performance metrics
- API rate limiting
- Automatic retry mechanisms

## Technology Stack

- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL (Neon Cloud)
- **Integrations**: REST APIs, Webhooks
- **Scheduling**: Node-cron for automated tasks
- **File Handling**: Multer for report uploads

## Installation

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up environment variables in `.env`
4. Run the server: `npm start`

## API Endpoints

### Insurance
- `POST /api/insurance/partners` - Register insurance partner
- `GET /api/insurance/partners` - List partners
- `POST /api/insurance/claims` - Submit claim
- `GET /api/insurance/claims` - Get claims
- `POST /api/insurance/authorization` - Request authorization

### Pharmacy
- `POST /api/pharmacy/partners` - Register pharmacy
- `GET /api/pharmacy/partners` - List pharmacies
- `POST /api/pharmacy/sync-catalog/:partnerId` - Sync drug catalog
- `GET /api/pharmacy/drugs/search` - Search drugs
- `POST /api/pharmacy/orders` - Place order

### Telemedicine
- `POST /api/telemedicine/providers` - Register provider
- `POST /api/telemedicine/sessions` - Schedule session
- `GET /api/telemedicine/sessions` - Get sessions

### Government Reporting
- `POST /api/government/agencies` - Register agency
- `POST /api/government/reports` - Submit report
- `GET /api/government/reports` - Get reports

### Integration Monitoring
- `GET /api/integrations/logs` - Get integration logs
- `GET /api/integrations/stats` - Get statistics

## Automated Features

### Automatic Reordering
The system checks inventory levels every 6 hours and automatically creates reorders for items below minimum stock levels.

### Real-time Synchronization
- Insurance claim status updates
- Pharmacy catalog updates
- Telemedicine session status

## Security

- API key authentication for partners
- Encrypted sensitive data storage
- Rate limiting for API calls
- Audit logging for all integrations

## Sample Partners

The system comes pre-configured with sample partners:
- HealthGuard Insurance
- MediCare HMO
- National Health Insurance (NHIS)
- MedPlus Pharmacy
- DocOnline Telemedicine
- Federal Ministry of Health
- Nigeria CDC

## External Access

Live URL: https://partner-integrations-morphvm-mkofwuzh.http.cloud.morph.so

## License

MIT
