# Privacy & Data Minimization Policy

## Public Verification Disclosure (`GET /v/:token` & `GET /api/verify/:token`)
Public QR verification returns **only**:
1. Driver Full Name
2. Driver Category (`EV CAR DRIVER`)
3. Driver / Card Number
4. Validity Date
5. Current Verification State (`Valid`, `Expired`, `Revoked / Inactive`, or `Invalid`)
6. Driver Photograph **only** when `show_photo_on_public_verify` is explicitly enabled in System Settings (disabled by default)

Public routes **never** expose:
- Employee / ID number
- Mobile number
- Blood group
- Emergency contact name or phone number
- Internal notes
- Audit log history or raw IP addresses

## Physical CR80 Card Disclosure
- **Front:** NavaTeja Cranes logo cutout, `EV CAR DRIVER`, driver photograph, full name, driver number, employee/ID number (card-only), blood group, validity date.
- **Back:** QR URL (`https://<domain>/v/<opaque-token>`), verification instruction, work location (`SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)`), emergency contact (controlled by `show_emergency_on_card` policy), and 3 concise Terms & Conditions.
