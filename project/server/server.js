require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");

const connectDB = require("./config/db");
const userRoutes = require("./routes/userRoutes");
const stockRoutes = require("./routes/stockRoutes");
const marketRoutes = require("./routes/marketRoutes");
const watchlistRoutes = require("./routes/watchlistRoutes");
const noteRoutes = require("./routes/noteRoutes");
const newsRoutes = require("./routes/newsRoutes");
//const dashboardRoutes = require("./routes/dashboardRoutes");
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

app.get("/", (req, res) => {
    res.send("API Server Running");
});

// Mount routes
app.use("/api/users", userRoutes);
app.use("/api/users", watchlistRoutes);
app.use("/api/stocks", stockRoutes);
app.use("/api/market", marketRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/news", newsRoutes);
//app.use("/api/dashboard", dashboardRoutes);

// Global error handler must stay last
app.use(errorHandler);

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error("MongoDB connection error:", error);
        process.exit(1);
    });