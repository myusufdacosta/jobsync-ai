// Prices shown in the app and charged through Paystack (amounts in cents).
export const PRO_MONTHLY = { cents: 9900, label: 'R99' } as const
export const JOB_PASS = { cents: 4900, label: 'R49', days: 30 } as const

// Paystack metadata value that marks a once-off pass purchase.
export const JOB_PASS_PRODUCT = 'job_pass'
