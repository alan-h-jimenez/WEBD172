require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const helmet = require("helmet");
const cors = require("cors");
const { body, validationResult } = require("express-validator");

const Course = require("./models/Course");
const User = require("./models/User");
const authenticateToken = require("./middleware/authenticateToken");
const errorHandler = require("./middleware/errorHandler");

const app = express();
const PORT = process.env.PORT || 3000;

const corsOptions = {
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json());

app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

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

app.post(
    "/api/register",
    [
        body("name").trim().notEmpty().withMessage("Name is required"),
        body("email").trim().isEmail().withMessage("A valid email is required"),
        body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters")
    ],
    async (req, res, next) => {
    try {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name, email, password } = req.body;
        const normalizedEmail = email.toLowerCase();

        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(400).json({
                message: "Unable to register user."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await User.create({
            name,
            email: normalizedEmail,
            password: hashedPassword
        });

        res.status(201).json({
            message: "User registered successfully"
        });
    } catch (error) {
        next(error);
        // console.log(error);

        // res.status(500).json({
        //     message: "Unable to register user."
        // });
    }
});

app.post(
    "/api/login",
    [
        body("email").trim().isEmail().withMessage("A valid email is required"),
        body("password").notEmpty().withMessage("Password is required")
    ],
    async (req, res, next) => {
    try {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { email, password } = req.body;
        const normalizedEmail = email.toLowerCase();

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }

        const user = await User.findOne({ email: normalizedEmail });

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
        next(error);
        // console.log(error);

        // res.status(500).json({
        //     message: "Unable to log in."
        // });
    }
});

app.get("/api/profile", authenticateToken, async (req, res, next) => {
    try {
        const user = await User.findById(req.user.userId).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.json(user);
    } catch (error) {
        next(error);
        // console.log(error);

        // res.status(500).json({
        //     message: "Unable to load profile."
        // });
    }
});

// --- Protected Course Routes ---

app.get("/api/courses", authenticateToken, async (req, res, next) => {
    try {
        const courses = await Course.find({});
        res.json(courses);
    } catch (error) {
        next(error);
        // console.error("Error fetching courses:", error);
        // res.status(500).json({ error: "Server error while fetching courses" });
    }
});

app.get("/api/courses/:id", authenticateToken, async (req, res, next) => {
    try {
        const course = await Course.findById(req.params.id);

        if (!course) {
            return res.status(404).json({ error: "Course not found." });
        }

        res.json(course);
    } catch (error) {
        next(error);
        // console.error("Error fetching course:", error);

        // if (error.name === "CastError") {
        //     return res.status(400).json({ error: "Invalid course ID format" });
        // }

        // res.status(500).json({ error: "Server error while fetching course" });
    }
});

app.post("/api/courses", authenticateToken, async (req, res, next) => {
    try {
        const newCourse = await Course.create(req.body);
        res.status(201).json(newCourse);
    } catch (error) {
        next(error);
        // console.error("Error creating course:", error);

        // if (error.name === "ValidationError") {
        //     return res.status(400).json({ error: error.message });
        // }

        // res.status(500).json({ error: "Server error while creating course" });
    }
});

app.put("/api/courses/:id", authenticateToken, async (req, res, next) => {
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
        next(error);
        // console.error("Error updating course:", error);

        // if (error.name === "ValidationError") {
        //     return res.status(400).json({ error: error.message });
        // }

        // if (error.name === "CastError") {
        //     return res.status(400).json({ error: "Invalid course ID format" });
        // }

        // res.status(500).json({ error: "Server error while updating course" });
    }
});

app.delete("/api/courses/:id", authenticateToken, async (req, res, next) => {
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
        next(error);
        // console.error("Error deleting course:", error);

        // if (error.name === "CastError") {
        //     return res.status(400).json({ error: "Invalid course ID format" });
        // }

        // res.status(500).json({ error: "Server error while deleting course" });
    }
});

app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});