const {
    validateBook,
    getBooks,
    addBook,
    deleteBook,
    resetBooks
} = require("../../utils/bookUtils");

describe("Book Utility Unit Tests", () => {

    beforeEach(() => {
        resetBooks();
    });

    test("should validate correct book details", () => {
        expect(validateBook("Atomic Habits", "James Clear")).toBe(true);
    });

    test("should reject missing book details", () => {
        expect(validateBook("Atomic Habits", "")).toBe(false);
    });

    test("should return all books", () => {
        expect(getBooks()).toHaveLength(2);
    });

    test("should add a new book", () => {
        const book = addBook("Clean Code", "Robert Martin");

        expect(book.title).toBe("Clean Code");
        expect(getBooks()).toHaveLength(3);
    });

    test("should reject invalid book details", () => {
        expect(() => addBook("Clean Code", "")).toThrow(
            "Title and author are required"
        );
    });

    test("should delete an existing book", () => {
        expect(deleteBook(1)).toBe(true);
        expect(getBooks()).toHaveLength(1);
    });

    test("should return false when deleting a nonexistent book", () => {
        expect(deleteBook(999)).toBe(false);
    });

});