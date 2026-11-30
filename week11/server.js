require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const Course = require("./models/Course");
const User = require("./models/User");
const authenticateToken = require("./middleware/authenticateToken");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

mongoose
    .connect(
        process.env.MONGODB_URI ||
        "mongodb://127.0.0.1:27017/mongooseCourseDemo"
    )
    .then(() => {
        console.log("Connected to MongoDB");
    })
    .catch((error) => {
        console.log("MongoDB connection error:", error);
    });

app.get("/", (req, res) => {
    res.send("WEBD 172 Lecture 11C JWT Authentication Demo");
});

// --- Auth Routes ---

app.post("/api/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "Name, email, and password are required."
            });
        }

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({
                message: "Unable to register user."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await User.create({
            name,
            email,
            password: hashedPassword
        });

        res.status(201).json({
            message: "User registered successfully"
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({
            message: "Unable to register user."
        });
    }
});

app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        const user = await User.findOne({ email });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                userId: user._id
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1h"
            }
        );

        res.json({
            message: "Login successful",
            token: token
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({
            message: "Unable to log in."
        });
    }
});

app.get("/api/profile", authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.json(user);
    } catch (error) {
        console.log(error);

        res.status(500).json({
            message: "Unable to load profile."
        });
    }
});

// --- Protected Course Routes ---

app.get("/api/courses", authenticateToken, async (req, res) => {
    try {
        const courses = await Course.find({});
        res.json(courses);
    } catch (error) {
        console.error("Error fetching courses:", error);
        res.status(500).json({ error: "Server error while fetching courses" });
    }
});

app.get("/api/courses/:id", authenticateToken, async (req, res) => {
    try {
        const course = await Course.findById(req.params.id);

        if (!course) {
            return res.status(404).json({ error: "Course not found." });
        }

        res.json(course);
    } catch (error) {
        console.error("Error fetching course:", error);

        if (error.name === "CastError") {
            return res.status(400).json({ error: "Invalid course ID format" });
        }

        res.status(500).json({ error: "Server error while fetching course" });
    }
});

app.post("/api/courses", authenticateToken, async (req, res) => {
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

app.put("/api/courses/:id", authenticateToken, async (req, res) => {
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

app.delete("/api/courses/:id", authenticateToken, async (req, res) => {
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