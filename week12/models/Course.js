const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema({
    number: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    units: { type: Number, required: true, min: 1, max: 6 },
    delivery: { type: String, default: "online" }
});

const Course = mongoose.model("Course", courseSchema);

module.exports = Course;
