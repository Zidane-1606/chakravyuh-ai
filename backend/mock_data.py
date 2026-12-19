"""Simulated ground truth, policy rules, and 1-click demo scripts for Chakravyuh AI."""

FICTIONAL_USER = {
    "name": "Aarav Sharma",
    "city": "Nagpur",
    "synthetic_phone": "+91 98230 11420",
    "synthetic_address": "Flat 402, Shivaji Nagar, Nagpur 440010",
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
}


def get_order_context() -> dict:
    """Return structured context passed to the frontend and LangGraph verification node."""
    return {
        "user_name": FICTIONAL_USER["name"],
        "order": ACTIVE_ORDER,
        "official_policy": SWIFTDROP_OFFICIAL_POLICY,
    }