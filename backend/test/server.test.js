const { test } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const app = require("../server");

// Test 1: Welcome API
test("GET / should return welcome message", async () => {
    const response = await request(app).get("/");

    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.text, "Book Library Backend is Running!");
});

// Test 2: Get all books
test("GET /api/books should return book list", async () => {
    const response = await request(app).get("/api/books");

    assert.strictEqual(response.status, 200);
    assert.ok(Array.isArray(response.body));
});

// Test 3: Add a book
test("POST /api/books should add a new book", async () => {
    const response = await request(app)
        .post("/api/books")
        .send({
            title: "Clean Code",
            author: "Robert C. Martin"
        });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(response.body.title, "Clean Code");
});

// Test 4: Reject invalid book
test("POST /api/books should reject missing fields", async () => {
    const response = await request(app)
        .post("/api/books")
        .send({
            title: "Incomplete Book"
        });

    assert.strictEqual(response.status, 400);
});

// Test 5: Delete a book
test("DELETE /api/books should delete a book", async () => {
    const addedBook = await request(app)
        .post("/api/books")
        .send({
            title: "Temporary Book",
            author: "Test Author"
        });

    const response = await request(app)
        .delete(`/api/books/${addedBook.body.id}`);

    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.body.message, "Book deleted successfully");
});