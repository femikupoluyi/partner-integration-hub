// API Base URL
const API_URL = window.location.hostname === 'localhost' 
    ? 'http://localhost:9003' 
    : window.location.origin;

// Initialize on page load
document.addEventListener('DOMContentLoaded', function() {
    loadStatistics();
    loadInsurancePartners();
    loadPharmacyPartners();
    loadTelemedicineProviders();
    loadGovernmentAgencies();
    loadRecentClaims();
    loadIntegrationLogs();
    
    // Set up auto-refresh
    setInterval(loadStatistics, 30000); // Refresh stats every 30 seconds
});

// Load integration statistics
async function loadStatistics() {
    try {
        const response = await fetch(`${API_URL}/api/integrations/stats`);
        if (response.ok) {
            const data = await response.json();
            
            // Update partner counts
            document.getElementById('insuranceCount').textContent = 
                data.active_partners.insurance_partners || 0;
            document.getElementById('pharmacyCount').textContent = 
                data.active_partners.pharmacy_partners || 0;
            document.getElementById('telemedicineCount').textContent = 
                data.active_partners.telemedicine_providers || 0;
            document.getElementById('governmentCount').textContent = 
                data.active_partners.government_agencies || 0;
            document.getElementById('ngoCount').textContent = 
                data.active_partners.ngo_partners || 0;
        }
    } catch (error) {
        console.error('Error loading statistics:', error);
    }
}

// Load insurance partners
async function loadInsurancePartners() {
    try {
        const response = await fetch(`${API_URL}/api/insurance/partners`);
        if (response.ok) {
            const partners = await response.json();
            
            const listContainer = document.getElementById('insurancePartnersList');
            listContainer.innerHTML = '';
            
            // Update select dropdown
            const select = document.querySelector('#claimForm select[name="partner_id"]');
            select.innerHTML = '<option value="">Select Partner</option>';
            
            partners.forEach(partner => {
                // Add to list
                const partnerCard = document.createElement('div');
                partnerCard.className = 'partner-card mb-3';
                partnerCard.innerHTML = `
                    <div class="d-flex justify-content-between align-items-start">
                        <div>
                            <h6>${partner.partner_name}</h6>
                            <span class="partner-badge ${partner.partner_type}">${partner.partner_type.toUpperCase()}</span>
                            <div class="text-muted small mt-2">
                                <i class="bi bi-envelope"></i> ${partner.contact_email || 'N/A'}
                            </div>
                        </div>
                        <div class="integration-status">
                            <span class="status-indicator ${partner.integration_status}"></span>
                            <small>${partner.integration_status}</small>
                        </div>
                    </div>
                `;
                listContainer.appendChild(partnerCard);
                
                // Add to select
                const option = document.createElement('option');
                option.value = partner.id;
                option.textContent = partner.partner_name;
                select.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading insurance partners:', error);
    }
}

// Load pharmacy partners
async function loadPharmacyPartners() {
    try {
        const response = await fetch(`${API_URL}/api/pharmacy/partners`);
        if (response.ok) {
            const partners = await response.json();
            
            // Display partner cards
            const container = document.getElementById('recentOrders');
            if (partners.length > 0) {
                partners.forEach(partner => {
                    const card = document.createElement('div');
                    card.className = 'mb-3 p-3 border rounded';
                    card.innerHTML = `
                        <h6>${partner.partner_name}</h6>
                        <small class="text-muted">
                            <i class="bi bi-geo-alt"></i> ${partner.city}, ${partner.state}<br>
                            <i class="bi bi-truck"></i> Delivery: ${partner.delivery_available ? 'Yes' : 'No'}
                            ${partner.delivery_available ? `(${partner.average_delivery_time}h avg)` : ''}
                        </small>
                        <div class="mt-2">
                            <button class="btn btn-sm btn-outline-primary" onclick="syncCatalog(${partner.id})">
                                <i class="bi bi-arrow-repeat"></i> Sync Catalog
                            </button>
                        </div>
                    `;
                    container.appendChild(card);
                });
            }
        }
    } catch (error) {
        console.error('Error loading pharmacy partners:', error);
    }
}

// Load telemedicine providers
async function loadTelemedicineProviders() {
    try {
        const response = await fetch(`${API_URL}/api/telemedicine/providers`);
        if (response.ok) {
            const providers = await response.json();
            
            const listContainer = document.getElementById('telemedicineProvidersList');
            listContainer.innerHTML = '';
            
            providers.forEach(provider => {
                const providerCard = document.createElement('div');
                providerCard.className = 'partner-card mb-3';
                providerCard.innerHTML = `
                    <h6>${provider.provider_name}</h6>
                    <span class="partner-badge telemedicine">${provider.service_type}</span>
                    <div class="text-muted small mt-2">
                        <i class="bi bi-cash"></i> Fee: ₦${provider.consultation_fee || 0}<br>
                        <i class="bi bi-link"></i> <a href="${provider.platform_url}" target="_blank" class="text-info">Platform</a>
                    </div>
                    <div class="mt-2">
                        <small>${JSON.parse(provider.specialties || '[]').join(', ')}</small>
                    </div>
                `;
                listContainer.appendChild(providerCard);
            });
        }
    } catch (error) {
        console.error('Error loading telemedicine providers:', error);
    }
}

// Load government agencies
async function loadGovernmentAgencies() {
    try {
        const response = await fetch(`${API_URL}/api/government/agencies`);
        if (response.ok) {
            const agencies = await response.json();
            
            const listContainer = document.getElementById('agenciesList');
            listContainer.innerHTML = '';
            
            agencies.forEach(agency => {
                const agencyCard = document.createElement('div');
                agencyCard.className = 'partner-card mb-3';
                agencyCard.innerHTML = `
                    <h6>${agency.agency_name}</h6>
                    <span class="partner-badge government">${agency.agency_type}</span>
                    <div class="text-muted small mt-2">
                        <i class="bi bi-calendar"></i> Reports: ${agency.reporting_frequency}<br>
                        <i class="bi bi-envelope"></i> ${agency.contact_email || 'N/A'}
                    </div>
                `;
                listContainer.appendChild(agencyCard);
            });
        }
    } catch (error) {
        console.error('Error loading government agencies:', error);
    }
}

// Load recent claims
async function loadRecentClaims() {
    try {
        const response = await fetch(`${API_URL}/api/insurance/claims`);
        if (response.ok) {
            const claims = await response.json();
            
            const tableBody = document.querySelector('#claimsTable tbody');
            tableBody.innerHTML = '';
            
            // Update claims count
            document.getElementById('claimsCount').textContent = claims.length;
            
            claims.forEach(claim => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${claim.claim_number}</td>
                    <td>${claim.partner_name || 'N/A'}</td>
                    <td>Patient ${claim.patient_id}</td>
                    <td>₦${parseFloat(claim.claim_amount || 0).toLocaleString()}</td>
                    <td><span class="badge badge-${getStatusClass(claim.status)}">${claim.status}</span></td>
                    <td>${new Date(claim.created_at).toLocaleDateString()}</td>
                    <td>
                        <button class="btn btn-sm btn-outline-info" onclick="viewClaim(${claim.id})">
                            <i class="bi bi-eye"></i>
                        </button>
                    </td>
                `;
                tableBody.appendChild(row);
            });
            
            // Initialize DataTable
            if ($.fn.DataTable.isDataTable('#claimsTable')) {
                $('#claimsTable').DataTable().destroy();
            }
            $('#claimsTable').DataTable({
                pageLength: 10,
                order: [[5, 'desc']]
            });
        }
    } catch (error) {
        console.error('Error loading claims:', error);
    }
}

// Search drugs
async function searchDrugs() {
    const query = document.getElementById('drugSearch').value;
    
    try {
        const response = await fetch(`${API_URL}/api/pharmacy/drugs/search?query=${encodeURIComponent(query)}`);
        if (response.ok) {
            const drugs = await response.json();
            
            const catalogContainer = document.getElementById('drugCatalog');
            catalogContainer.innerHTML = '';
            
            if (drugs.length === 0) {
                catalogContainer.innerHTML = '<p class="text-muted">No drugs found</p>';
                return;
            }
            
            const table = document.createElement('table');
            table.className = 'table table-dark table-striped';
            table.innerHTML = `
                <thead>
                    <tr>
                        <th>Drug Name</th>
                        <th>Generic</th>
                        <th>Category</th>
                        <th>Price</th>
                        <th>Stock</th>
                        <th>Partner</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${drugs.map(drug => `
                        <tr>
                            <td>${drug.drug_name}</td>
                            <td>${drug.generic_name || '-'}</td>
                            <td>${drug.category || '-'}</td>
                            <td>₦${drug.unit_price}</td>
                            <td>${drug.stock_quantity || 0}</td>
                            <td>${drug.partner_name}</td>
                            <td>
                                <button class="btn btn-sm btn-success" onclick="addToOrder(${drug.id})">
                                    <i class="bi bi-cart-plus"></i>
                                </button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            `;
            catalogContainer.appendChild(table);
        }
    } catch (error) {
        console.error('Error searching drugs:', error);
    }
}

// Sync pharmacy catalog
async function syncCatalog(partnerId) {
    try {
        const response = await fetch(`${API_URL}/api/pharmacy/sync-catalog/${partnerId}`, {
            method: 'POST'
        });
        
        if (response.ok) {
            const result = await response.json();
            alert(`Catalog synced successfully! ${result.items_synced} items updated.`);
        } else {
            alert('Failed to sync catalog');
        }
    } catch (error) {
        console.error('Error syncing catalog:', error);
        alert('Failed to sync catalog');
    }
}

// Load integration logs
async function loadIntegrationLogs() {
    const partnerType = document.getElementById('logPartnerType').value;
    const status = document.getElementById('logStatus').value;
    
    let url = `${API_URL}/api/integrations/logs`;
    const params = [];
    if (partnerType) params.push(`partner_type=${partnerType}`);
    if (status) params.push(`status=${status}`);
    if (params.length > 0) url += '?' + params.join('&');
    
    try {
        const response = await fetch(url);
        if (response.ok) {
            const logs = await response.json();
            
            const logsContainer = document.getElementById('integrationLogs');
            logsContainer.innerHTML = '';
            
            if (logs.length === 0) {
                logsContainer.innerHTML = '<p class="text-muted">No integration logs found</p>';
                return;
            }
            
            logs.forEach(log => {
                const logItem = document.createElement('div');
                logItem.className = 'timeline-item';
                logItem.innerHTML = `
                    <div class="d-flex justify-content-between">
                        <div>
                            <strong>${log.action}</strong>
                            <span class="partner-badge ${log.partner_type}">${log.partner_type}</span>
                            <span class="badge badge-${log.status === 'success' ? 'active' : 'failed'}">${log.status}</span>
                        </div>
                        <small class="text-muted">${new Date(log.created_at).toLocaleString()}</small>
                    </div>
                    ${log.error_message ? `<div class="text-danger small mt-1">${log.error_message}</div>` : ''}
                    ${log.processing_time_ms ? `<div class="text-muted small">Processing time: ${log.processing_time_ms}ms</div>` : ''}
                `;
                logsContainer.appendChild(logItem);
            });
        }
    } catch (error) {
        console.error('Error loading integration logs:', error);
    }
}

// Submit insurance claim
async function submitClaim() {
    const form = document.getElementById('claimForm');
    const formData = new FormData(form);
    const claim = Object.fromEntries(formData);
    
    // Add additional required fields
    claim.hospital_id = '2e5900f8-f2b9-4f62-bb16-8c3f41d4f08c'; // Default hospital ID
    claim.patient_id = 1;
    claim.procedure_codes = ['99213']; // Example procedure code
    claim.supporting_documents = [];
    
    try {
        const response = await fetch(`${API_URL}/api/insurance/claims`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(claim)
        });
        
        if (response.ok) {
            alert('Claim submitted successfully!');
            bootstrap.Modal.getInstance(document.getElementById('submitClaimModal')).hide();
            form.reset();
            loadRecentClaims();
        } else {
            alert('Failed to submit claim');
        }
    } catch (error) {
        console.error('Error submitting claim:', error);
        alert('Failed to submit claim');
    }
}

// Helper function to get status class
function getStatusClass(status) {
    switch(status) {
        case 'approved':
        case 'paid':
        case 'completed':
            return 'active';
        case 'pending':
        case 'submitted':
            return 'pending';
        case 'rejected':
        case 'failed':
            return 'failed';
        default:
            return 'secondary';
    }
}

// View claim details
function viewClaim(claimId) {
    // This would open a modal with claim details
    console.log('View claim:', claimId);
}

// Add drug to order
function addToOrder(drugId) {
    // This would add the drug to a shopping cart
    console.log('Add to order:', drugId);
    alert('Drug added to order');
}

// Initialize search on enter key
document.getElementById('drugSearch')?.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        searchDrugs();
    }
});
