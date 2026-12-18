const request = require("supertest");
const app = require("../../server");

describe("Book Library Integration Tests", () => {

    test("should add a book and retrieve it", async () => {
        // Add a book
        const addResponse = await request(app)
            .post("/api/books")
            .send({
                title: "Integration Testing",
                author: "Test Author"
            });

        expect(addResponse.status).toBe(201);

        const bookId = addResponse.body.id;

        // Retrieve all books
        const getResponse = await request(app)
            .get("/api/books");

        expect(getResponse.status).toBe(200);

        // Verify the added book exists
        const book = getResponse.body.find(
            book => book.id === bookId
        );

        expect(book).toBeDefined();
        expect(book.title).toBe("Integration Testing");
    });

    test("should add and then delete a book", async () => {
        // Add a book
        const addResponse = await request(app)
            .post("/api/books")
            .send({
                title: "Temporary Book",
                author: "Test Author"
            });

        const bookId = addResponse.body.id;

        // Delete the book
        const deleteResponse = await request(app)
            .delete(`/api/books/${bookId}`);

        expect(deleteResponse.status).toBe(200);

        // Verify it no longer exists
        const getResponse = await request(app)
            .get("/api/books");

        const deletedBook = getResponse.body.find(
            book => book.id === bookId
        );

        expect(deletedBook).toBeUndefined();
    });

});