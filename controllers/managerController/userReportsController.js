import UserModel from "../../models/user.js";

/**
 * MANAGER AND ABOVE - View user details
 */
export const showUserDetails = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ 
        status: false, 
        message: "User ID is required" 
      });
    }

    const details = await UserModel.findOne({ _id: userId });
    
    if (!details) {
      return res.status(404).json({ 
        status: false, 
        message: "User does not exist" 
      });
    }
    
    return res.status(200).json({ 
      status: true, 
      message: "User details received", 
      data: details 
    });
  } catch (error) {
    res.status(500).json({ 
      status: false, 
      message: "Error fetching user details", 
      error: error.message 
    });
  }
};

/**
 * MANAGER AND ABOVE - Generate user reports
 */
export const generateUserReport = async (req, res) => {
  try {
    const totalUsers = await UserModel.countDocuments();
    const activeUsers = await UserModel.countDocuments({ status: "active" });
    const inactiveUsers = await UserModel.countDocuments({ status: "inactive" });
    
    const maleUsers = await UserModel.countDocuments({ gender: "male" });
    const femaleUsers = await UserModel.countDocuments({ gender: "female" });

    const report = {
      totalUsers,
      activeUsers,
      inactiveUsers,
      maleUsers,
      femaleUsers,
      generatedAt: new Date().toISOString(),
      generatedBy: req.user.email
    };

    res.status(200).json({ 
      status: true, 
      message: "Report generated successfully", 
      data: report 
    });
  } catch (error) {
    res.status(500).json({ 
      status: false, 
      message: "Error generating report", 
      error: error.message 
    });
  }
};
