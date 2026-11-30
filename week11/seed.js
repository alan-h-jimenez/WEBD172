require("dotenv").config();

const mongoose = require("mongoose");
const Course = require("./models/Course");

const courses = [
    { number: "ACCT135", title: "Principles of Auditing", department: "Accounting", units: 3, delivery: "online" },
    { number: "ARCH100", title: "Graphic Design Communication I", department: "Architecture", units: 2, delivery: "online" },
    { number: "ARCH126", title: "History of Ancient World Architecture", department: "Architecture", units: 3, delivery: "online" },
    { number: "ARCH226", title: "Architectural Theory", department: "Architecture", units: 3, delivery: "online" },
    { number: "BUSE101", title: "Business Mathematics", department: "Business", units: 3, delivery: "online" },
    { number: "BUSE201", title: "Business Organization and Management", department: "Business", units: 3, delivery: "online" },
    { number: "ECON120", title: "Principles of Macroeconomics", department: "Economics", units: 3, delivery: "online" },
    { number: "PHYS195", title: "Mechanics", department: "Physics", units: 5, delivery: "online" },
    { number: "REAL105", title: "Legal Aspects of Real Estate I", department: "Real Estate", units: 3, delivery: "online" },
    { number: "REAL120", title: "Real Estate Practice", department: "Real Estate", units: 3, delivery: "online" },
    { number: "REAL130", title: "Real Property Management", department: "Real Estate", units: 3, delivery: "online" },
    { number: "SPAN101", title: "First Course in Spanish", department: "Spanish", units: 5, delivery: "online" }
];

async function seedDatabase() {
    try {
        await mongoose.connect(
            process.env.MONGODB_URI ||
            "mongodb://127.0.0.1:27017/mongooseCourseDemo"
        );

        await Course.deleteMany({});
        await Course.insertMany(courses);

        console.log("Database seeded successfully");
    } catch (error) {
        console.error("Seed error:", error);
    } finally {
        await mongoose.connection.close();
    }
}

seedDatabase();
