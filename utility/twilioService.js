import twilio from 'twilio';

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhone = process.env.TWILIO_PHONE;
const isDevelopment = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

const client = twilio(accountSid, authToken);

export const sendOTP = async (mobile, otp) => {
  try {
    if (isDevelopment) {
      console.log('\n DEVELOPMENT MODE ');
      console.log(`Mobile: ${mobile}`);
      console.log(`OTP: ${otp}`);
      console.log('Valid for: 5 minutes');
      return { success: true, messageSid: 'dev-mode-no-sms-sent' };
    }

    const message = await client.messages.create({
      body: `Your OTP for Dating App login is: ${otp}. Valid for 5 minutes. Do not share with anyone.`,
      from: twilioPhone,
      to: mobile
    });
    
    console.log('OTP sent successfully:', message.sid);
    return { success: true, messageSid: message.sid };
  } catch (error) {
    console.error('Twilio error:', error);
    
    console.log('\nTwilio SMS failed, using console mode:');
    console.log(`Mobile: ${mobile}`);
    console.log(`OTP: ${otp}`);
    console.log('Valid for: 5 minutes\n');
    
    return { success: true, messageSid: 'fallback-console-mode' };
  }
};

export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};
