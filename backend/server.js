const express = require("express");
const cors = require("cors");

const app = express();
const PORT = 3100;

app.use(cors());
app.use(express.json());

// Temporary book storage
let books = [
    { id: 1, title: "Atomic Habits", author: "James Clear" },
    { id: 2, title: "The Alchemist", author: "Paulo Coelho" }
];

// Welcome API
app.get("/", (req, res) => {
    res.send("Book Library Backend is Running!");
});

// Get all books
app.get("/api/books", (req, res) => {
    res.json(books);
});

// Add a new book
app.post("/api/books", (req, res) => {
    const { title, author } = req.body;

    if (!title || !author) {
        return res.status(400).json({ message: "Title and author are required" });
    }

    const newBook = {
        id: Date.now(),
        title,
        author
    };

    books.push(newBook);

    res.status(201).json(newBook);
});

// Delete a book
app.delete("/api/books/:id", (req, res) => {
    const id = Number(req.params.id);

    books = books.filter(book => book.id !== id);

    res.json({ message: "Book deleted successfully" });
});

// Start server
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Book Library Backend running on port ${PORT}`);
    });
}

module.exports = app;