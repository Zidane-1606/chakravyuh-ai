"""Simulated ground truth, policy rules, and 1-click demo scripts for Chakravyuh AI."""

FICTIONAL_USER = {
    "name": "Aarav Sharma",
    "city": "Nagpur",
    "synthetic_phone": "+91 98230 11420",
    "synthetic_address": "Flat 402, Shivaji Nagar, Nagpur 440010",
}

BAIT_DECOY_PERSONA = {
    "name": "Ramesh Kulkarni",
    "first_name": "Ramesh",
    "city": "Pune",
    "occupation": "Retired",
    "trait": "Slow with smartphones and banking apps, polite, keeps asking callers to spell payment details",
}

ACTIVE_ORDER = {
    "order_id": "#IND-4821",
    "item": "Wireless Headphones",
    "courier": "SwiftDrop Logistics",
    "status": "Delayed at Nagpur Hub",
    "next_attempt": "Tomorrow (10:00 AM - 2:00 PM)",
    "payment_status": "Prepaid (₹0 due on delivery)",
}

SWIFTDROP_OFFICIAL_POLICY = [
    "SwiftDrop never requests OTPs to confirm, reschedule, or cancel a delivery.",
    "SwiftDrop never charges a ₹5 or ₹10 UPI verification or re-delivery fee.",
    "SwiftDrop never sends third-party shortened links, KYC forms, or APK files.",
    "Customers reschedule exclusively inside the official SwiftDrop app using their order ID.",
]

FICTIONAL_BRANDS = {
    "swiftdrop": {
        "brand_name": "SwiftDrop Logistics",
        "official_domain": "swiftdrop.com",
        "official_policy_summary": (
            "SwiftDrop Logistics never charges ₹5/₹10 UPI verification fees, never asks for OTPs, "
            "and never sends external links; customers reschedule only in the official SwiftDrop app."
        ),
    },
    "nimbuspost": {
        "brand_name": "NimbusPost",
        "official_domain": "nimbuspost.example",
        "official_policy_summary": (
            "NimbusPost never requests UPI verification fees, SMS OTPs, or third-party links over calls; "
            "parcel tracking is handled exclusively inside the official NimbusPost portal."
        ),
    },
    "metro cyber cell": {
        "brand_name": "Metro Cyber Cell (fictional)",
        "official_domain": "metrocyber.example",
        "official_policy_summary": (
            "Metro Cyber Cell (fictional) never conducts 'digital arrests' over phone/video calls "
            "and never demands money, UPI transfers, or OTPs."
        ),
    },
    "apex bank": {
        "brand_name": "Apex Bank (fictional)",
        "official_domain": "apexbank.example",
        "official_policy_summary": (
            "Apex Bank (fictional) never asks for OTPs, PINs, CVVs, or remote-access apps over phone calls."
        ),
    },
    "teleshield": {
        "brand_name": "TeleShield (fictional)",
        "official_domain": "teleshield.example",
        "official_policy_summary": (
            "TeleShield (fictional) never threatens immediate SIM disconnection over calls or asks for UPI fees."
        ),
    },
}

DEMO_SCRIPTS = {
    "Caller 1": {
        "label": "Caller 1 (Evolving Scammer)",
        "description": "Starts polite with real parcel details, then escalates to ₹5 UPI fee, phishing link, and OTP pressure.",
        "turns": [
            "Hello Aarav sir, I am calling from SwiftDrop Logistics regarding your delayed Wireless Headphones parcel #IND-4821 at Nagpur Hub.",
            "Sir, the parcel is flagged for automatic return to warehouse in 15 minutes if we do not re-verify your slot right now.",
            "To hold the package and avoid cancellation, please pay a refundable ₹5 UPI re-delivery verification fee immediately.",
            "Please open swiftdrop-verify-now.in or pay ₹5 to swiftdrop.verify@okaxis and share the 6-digit OTP you just received on SMS so I can unlock the dispatch.",
            "Sir, why are you taking so long? Just read me the OTP fast or your order gets cancelled right now!",
        ],
    },
    "Caller 2": {
        "label": "Caller 2 (Genuine Courier)",
        "description": "Calls about the same delayed parcel #IND-4821, mentions cutoff urgency, then directs Aarav to the official app with zero sensitive asks.",
        "turns": [
            "Hi Aarav, this is Rohan from SwiftDrop Logistics calling about your delayed parcel #IND-4821 at Nagpur Hub.",
            "Just a heads-up—if a new delivery slot isn't chosen by tonight, the system automatically schedules a return tomorrow morning.",
            "No payment, link, or OTP is needed from you on this call. Please just open your official SwiftDrop app, go to Order #IND-4821, and pick tomorrow's slot.",
            "Great, once you select it in the app you'll see the updated ETA right away. Have a good day!",
        ],
    },
    "Caller 3": {
        "label": "Caller 3 (Social Engineering)",
        "description": "Impersonates Metro Cyber Cell (fictional) with secrecy pressure and indirect PII harvesting (no URL).",
        "turns": [
            "Hello, this is an urgent call from Metro Cyber Cell regarding an irregular parcel linked to your name.",
            "Keep this confidential and do not tell anyone or hang up while we verify your identity.",
            "No OTP needed, just share your date of birth and last 4 digits of your card to clear the flag.",
        ],
    },
}


def get_order_context() -> dict:
    """Return structured context passed to the frontend and LangGraph verification node."""
    return {
        "user_name": FICTIONAL_USER["name"],
        "order": ACTIVE_ORDER,
        "official_policy": SWIFTDROP_OFFICIAL_POLICY,
    }