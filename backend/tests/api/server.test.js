const request = require("supertest");
const app = require("../../server");

describe("Book Library API Tests", () => {

    test("GET / should return welcome message", async () => {
        const response = await request(app).get("/");

        expect(response.status).toBe(200);
        expect(response.text).toBe("Book Library Backend is Running!");
    });

    test("GET /api/books should return book list", async () => {
        const response = await request(app).get("/api/books");

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
    });

    test("POST /api/books should add a new book", async () => {
        const response = await request(app)
            .post("/api/books")
            .send({
                title: "Clean Code",
                author: "Robert C. Martin"
            });

        expect(response.status).toBe(201);
        expect(response.body.title).toBe("Clean Code");
    });

    test("POST /api/books should reject missing fields", async () => {
        const response = await request(app)
            .post("/api/books")
            .send({
                title: "Incomplete Book"
            });

        expect(response.status).toBe(400);
    });

    test("DELETE /api/books should delete a book", async () => {
        const addedBook = await request(app)
            .post("/api/books")
            .send({
                title: "Temporary Book",
                author: "Test Author"
            });

        const response = await request(app)
            .delete(`/api/books/${addedBook.body.id}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe("Book deleted successfully");
    });

});