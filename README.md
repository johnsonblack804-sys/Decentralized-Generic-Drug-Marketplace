# 💊 Decentralized Generic Drug Marketplace

Welcome to a revolutionary Web3 solution for affordable healthcare! This project creates a decentralized marketplace on the Stacks blockchain, connecting generic drug manufacturers directly with pharmacies in high-poverty zones. By eliminating middlemen, it reduces costs, ensures transparency, and improves access to essential medications for underserved communities.

## ✨ Features

🔗 Direct peer-to-peer connections between manufacturers and pharmacies  
💰 Lower drug prices through competitive listings and escrow payments  
📊 Transparent supply chain tracking with immutable records  
⭐ Reputation system to build trust among participants  
⚖️ Dispute resolution for fair transactions  
🌍 Focused on high-poverty zones with geolocation verification  
🔒 Secure compliance checks for regulatory standards  
📈 Inventory management to prevent shortages  

## 🛠 How It Works

This marketplace leverages the Stacks blockchain and Clarity smart contracts to handle all aspects of drug sourcing securely and efficiently. The system involves 8 smart contracts to manage registration, listings, orders, payments, reputation, disputes, inventory, and governance.

### Core Smart Contracts
1. **UserRegistry.clar**: Registers manufacturers and pharmacies with KYC-like verification (e.g., addresses, licenses) and geolocation data to prioritize high-poverty zones.  
2. **DrugListing.clar**: Allows manufacturers to list generic drugs with details like name, dosage, price, quantity, and expiration dates.  
3. **OrderManagement.clar**: Handles order placement, confirmation, and status updates (e.g., pending, shipped, delivered).  
4. **PaymentEscrow.clar**: Manages secure escrow for payments using STX or a stablecoin token, releasing funds only upon delivery confirmation.  
5. **ReputationSystem.clar**: Tracks ratings and reviews post-transaction to build trust scores for users.  
6. **DisputeResolution.clar**: Enables arbitration for issues like non-delivery or quality disputes, with community voting.  
7. **InventoryTracker.clar**: Monitors real-time inventory levels to avoid over-selling and ensure supply chain reliability.  
8. **GovernanceDAO.clar**: Allows token holders to vote on platform updates, fees, or zone expansions.  

**For Manufacturers**  
- Register via UserRegistry and verify your location.  
- Use DrugListing to add your generic drugs with hashes for authenticity.  
- Accept orders through OrderManagement and update inventory in InventoryTracker.  
- Receive payments from PaymentEscrow after pharmacy confirmation.  
- Build your reputation with positive ratings in ReputationSystem.  

**For Pharmacies**  
- Register and specify your high-poverty zone location.  
- Browse and search listings via DrugListing.  
- Place orders using OrderManagement and fund the escrow.  
- Confirm delivery to release payments and rate the manufacturer.  
- Escalate issues to DisputeResolution if needed.  

**For Verifiers/Regulators**  
- Query any contract (e.g., get-listing-details or get-order-status) for transparent audits.  
- Use GovernanceDAO to propose compliance improvements.  

That's it! A trustless, cost-effective way to source generic drugs, directly impacting real-world healthcare affordability in vulnerable areas.