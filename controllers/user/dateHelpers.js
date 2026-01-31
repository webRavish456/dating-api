// Helper functions for date handling

// Convert mm-dd-yyyy to IST Date object for storage
export const convertToISTDate = (dateString) => {
  try {
    const [month, day, year] = dateString.split("-").map(Number);
    
    if (!month || !day || !year) {
      throw new Error('Invalid date format');
    }
    
    // Create date at 5:30 AM UTC to represent IST midnight
    return new Date(Date.UTC(year, month - 1, day, 5, 30, 0, 0));
  } catch (error) {
    throw new Error('Invalid date format. Expected mm-dd-yyyy');
  }
};

// Convert UTC date from MongoDB back to IST format for display
export const convertFromISTDate = (utcDate) => {
  try {
    // Convert to IST timezone
    const istDate = new Date(utcDate.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    
    const month = String(istDate.getMonth() + 1).padStart(2, '0');
    const day = String(istDate.getDate()).padStart(2, '0');
    const year = istDate.getFullYear();
    
    return `${month}-${day}-${year}`;
  } catch (error) {
    throw new Error('Error converting date to IST format');
  }
};

// Get IST date as readable string
export const getISTDateString = (utcDate) => {
  return utcDate.toLocaleString('en-IN', { 
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
};

// Usage examples:
// const dobIST = convertToISTDate("06-15-1995"); // For storage
// const displayDate = convertFromISTDate(user.dob); // For display
// const readableDate = getISTDateString(user.dob); // For readable format