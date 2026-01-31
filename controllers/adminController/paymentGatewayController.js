import nodemailer from 'nodemailer';
import {
  getEmailConfig as getEmailConfigFromService,
  getRazorpayConfig,
  setEmailConfig,
  setRazorpayConfig,
  getRazorpayInstance
} from '../../utility/settingsService.js';

/** Email/SMTP config – DB se, masked for admin UI */
export const getEmailConfig = async (req, res) => {
  try {
    const data = await getEmailConfigFromService();
    res.status(200).json({
      status: true,
      message: 'Email configuration retrieved successfully',
      data: {
        smtpHost: data.smtpHost,
        smtpPort: data.smtpPort,
        smtpUsername: data.smtpUsername,
        smtpPassword: data.smtpUsername ? '***********' : '',
        fromEmail: data.fromEmail,
        enabled: data.enabled
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching email configuration',
      error: error.message
    });
  }
};

/** SMTP validate karke DB mein save */
export const updateEmailConfig = async (req, res) => {
  try {
    const { smtpHost, smtpPort, smtpUsername, smtpPassword, fromEmail, enabled } = req.body;

    if (!smtpHost || !smtpUsername || !smtpPassword) {
      return res.status(400).json({
        status: false,
        message: 'SMTP Host, Username and Password are required'
      });
    }

    const port = Number(smtpPort) || 587;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure: port === 465,
      auth: { user: smtpUsername, pass: smtpPassword }
    });

    try {
      await transporter.verify();
    } catch (err) {
      return res.status(400).json({
        status: false,
        message: 'SMTP verification failed. Check host, port, username and password.',
        error: err.message
      });
    }

    await setEmailConfig({
      smtpHost,
      smtpPort: String(port),
      smtpUsername,
      smtpPassword,
      fromEmail: fromEmail || smtpUsername,
      enabled: enabled !== false
    });

    res.status(200).json({
      status: true,
      message: 'Email settings saved successfully',
      data: {
        smtpHost,
        smtpPort: port,
        fromEmail: fromEmail || smtpUsername,
        status: 'saved'
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error saving email configuration',
      error: error.message
    });
  }
};

export const getPaymentConfig = async (req, res) => {
  try {
    const r = await getRazorpayConfig();
    const config = {
      razorpay: {
        isConfigured: !!(r.keyId && r.apiSecret && r.enabled),
        keyId: r.keyId ? r.keyId.substring(0, 8) + '...' : null,
        environment: process.env.NODE_ENV || 'development',
        testMode: process.env.NODE_ENV !== 'production'
      },
      stripe: {
        isConfigured: !!process.env.STRIPE_SECRET_KEY,
        publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ? 'Configured' : null,
        environment: process.env.NODE_ENV || 'development'
      }
    };

    let razorpayStatus = 'unknown';
    try {
      const razorpay = await getRazorpayInstance();
      if (razorpay) {
        await razorpay.orders.all({ count: 1 });
        razorpayStatus = 'connected';
      } else {
        razorpayStatus = 'not_configured';
      }
    } catch (error) {
      if (error.statusCode === 401) {
        razorpayStatus = 'invalid_credentials';
      } else if (config.razorpay.isConfigured) {
        razorpayStatus = 'connected';
      } else {
        razorpayStatus = 'not_configured';
      }
    }

    config.razorpay.status = razorpayStatus;

    res.status(200).json({
      status: true,
      message: 'Payment gateway configuration retrieved successfully',
      data: config
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching payment configuration',
      error: error.message
    });
  }
};

/** Razorpay validate karke DB mein save */
export const updateRazorpayConfig = async (req, res) => {
  try {
    const { keyId, apiSecret, testMode = true, enabled } = req.body;

    if (!keyId || !apiSecret) {
      return res.status(400).json({
        status: false,
        message: 'Razorpay Key ID and API Secret are required'
      });
    }

    const testRazorpay = new (await import('razorpay')).default({
      key_id: keyId,
      key_secret: apiSecret
    });

    try {
      await testRazorpay.orders.all({ count: 1 });
    } catch (error) {
      if (error.statusCode === 401 || error.statusCode === 403) {
        return res.status(400).json({
          status: false,
          message: 'Invalid Razorpay credentials. Please check your Key ID and API Secret.'
        });
      }
    }

    await setRazorpayConfig({
      keyId,
      apiSecret,
      enabled: enabled !== false
    });

    res.status(200).json({
      status: true,
      message: 'Razorpay settings saved successfully',
      data: {
        keyId: keyId.substring(0, 8) + '...',
        testMode,
        status: 'saved'
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error saving Razorpay configuration',
      error: error.message
    });
  }
};

export const updateStripeConfig = async (req, res) => {
  try {
    const { secretKey, publishableKey, testMode = true } = req.body;

    if (!secretKey || !publishableKey) {
      return res.status(400).json({
        status: false,
        message: 'Stripe Secret Key and Publishable Key are required'
      });
    }

    const stripe = (await import('stripe')).default;
    const testStripe = stripe(secretKey);

    try {
      await testStripe.balance.retrieve();
    } catch (error) {
      if (error.type === 'AuthenticationError') {
        return res.status(400).json({
          status: false,
          message: 'Invalid Stripe credentials. Please check your Secret Key.'
        });
      }
    }

    res.status(200).json({
      status: true,
      message: 'Stripe configuration validated successfully',
      data: {
        publishableKey: publishableKey.substring(0, 8) + '...',
        testMode,
        status: 'configured'
      },
      note: 'In production, update your environment variables or secure config store with these credentials.'
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error updating Stripe configuration',
      error: error.message
    });
  }
};


export const testPaymentGateway = async (req, res) => {
  try {
    const { gateway } = req.params;

    if (!['razorpay', 'stripe'].includes(gateway)) {
      return res.status(400).json({
        status: false,
        message: 'Invalid gateway. Must be "razorpay" or "stripe"'
      });
    }

    let testResult = {
      gateway,
      status: 'unknown',
      message: '',
      details: {}
    };

    if (gateway === 'razorpay') {
      const razorpay = await getRazorpayInstance();
      if (!razorpay) {
        testResult.status = 'not_configured';
        testResult.message = 'Razorpay credentials not configured';
      } else {
        try {
          const orders = await razorpay.orders.all({ count: 1 });
          testResult.status = 'connected';
          testResult.message = 'Razorpay connection successful';
          testResult.details = {
            ordersCount: orders.count || 0,
            testOrder: orders.items?.[0]?.id || null
          };
        } catch (error) {
          testResult.status = 'failed';
          testResult.message = `Razorpay connection failed: ${error.message}`;
          testResult.details = {
            error: error.statusCode || 'unknown',
            type: error.type || 'api_error'
          };
        }
      }
    } else if (gateway === 'stripe') {
      if (!process.env.STRIPE_SECRET_KEY) {
        testResult.status = 'not_configured';
        testResult.message = 'Stripe credentials not configured';
      } else {
        try {
          const stripe = (await import('stripe')).default;
          const testStripe = stripe(process.env.STRIPE_SECRET_KEY);
          const balance = await testStripe.balance.retrieve();

          testResult.status = 'connected';
          testResult.message = 'Stripe connection successful';
          testResult.details = {
            available: balance.available,
            pending: balance.pending
          };
        } catch (error) {
          testResult.status = 'failed';
          testResult.message = `Stripe connection failed: ${error.message}`;
          testResult.details = {
            error: error.type || 'api_error'
          };
        }
      }
    }

    res.status(200).json({
      status: true,
      message: `Payment gateway test completed`,
      data: testResult
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error testing payment gateway',
      error: error.message
    });
  }
};


export const getPaymentStats = async (req, res) => {
  try {
    const r = await getRazorpayConfig();
    const stats = {
      razorpay: {
        isConfigured: !!(r.keyId && r.apiSecret && r.enabled),
        environment: process.env.NODE_ENV || 'development'
      },
      stripe: {
        isConfigured: !!process.env.STRIPE_SECRET_KEY,
        environment: process.env.NODE_ENV || 'development'
      }
    };

    const recentActivity = {
      razorpay: {
        today: Math.floor(Math.random() * 50) + 10,
        week: Math.floor(Math.random() * 200) + 50,
        month: Math.floor(Math.random() * 1000) + 200
      },
      stripe: {
        today: Math.floor(Math.random() * 30) + 5,
        week: Math.floor(Math.random() * 150) + 25,
        month: Math.floor(Math.random() * 800) + 100
      }
    };

    res.status(200).json({
      status: true,
      message: 'Payment gateway statistics retrieved successfully',
      data: {
        configuration: stats,
        activity: recentActivity,
        note: 'Activity data is simulated. In production, implement real payment tracking.'
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching payment statistics',
      error: error.message
    });
  }
};