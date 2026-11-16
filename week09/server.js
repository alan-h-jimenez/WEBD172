require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const Course = require("./models/Course");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

mongoose.connect(
        process.env.MONGODB_URI ||
        "mongodb://127.0.0.1:27017/mongooseCourseDemo"
    )
    .then(() => {
        console.log("Connected to MongoDB");
    })
    .catch((error) => {
        console.log("MongoDB connection error:", error);
    });

//Put Mongoos Crud Methods here

app.get("/api/courses", async (req, res) => {
    try {
        const courses = await Course.find({});
        res.json(courses);
    } catch (error) {
        console.error("Error fetching courses:", error);
        res.status(500).json({ error: "Server error while fetching courses" });
    }
});

app.get("/api/courses/:id", async (req, res) => {
    try {
        const courses = await Course.findById(req.params.id);
        res.json(courses);
    } catch (error) {
        console.error("Error fetching courses:", error);
        res.status(404).json({ error: "Course not found." });
    }
});

app.post("/api/courses", async (req, res) => {
    try {
        const newCourse = await Course.create(req.body);
        res.status(201).json(newCourse);
    } catch (error) {
        console.error("Error creating course:", error);
        
        if (error.name === "ValidationError") {
            return res.status(400).json({ error: error.message });
        }
        
        res.status(500).json({ error: "Server error while creating course" });
    }
});

app.put("/api/courses/:id", async (req, res) => {
    try {
        const updatedCourse = await Course.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        );

        if (!updatedCourse) {
            return res.status(404).json({ error: "Course not found" });
        }

        res.json(updatedCourse);
    } catch (error) {
        console.error("Error updating course:", error);

        if (error.name === "ValidationError") {
            return res.status(400).json({ error: error.message });
        }

        if (error.name === "CastError") {
            return res.status(400).json({ error: "Invalid course ID format" });
        }

        res.status(500).json({ error: "Server error while updating course" });
    }
});

app.delete("/api/courses/:id", async (req, res) => {
    try {
        const deletedCourse = await Course.findByIdAndDelete(req.params.id);

        if (!deletedCourse) {
            return res.status(404).json({ error: "Course not found" });
        }

        res.json({ 
            message: "Course deleted successfully", 
            deletedCourse 
        });
    } catch (error) {
        console.error("Error deleting course:", error);

        if (error.name === "CastError") {
            return res.status(400).json({ error: "Invalid course ID format" });
        }

        res.status(500).json({ error: "Server error while deleting course" });
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
