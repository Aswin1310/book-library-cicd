let books = [
    { id: 1, title: "Atomic Habits", author: "James Clear" },
    { id: 2, title: "The Alchemist", author: "Paulo Coelho" }
];

function validateBook(title, author) {
    return Boolean(title && author);
}

function getBooks() {
    return books;
}

function addBook(title, author) {
    if (!validateBook(title, author)) {
        throw new Error("Title and author are required");
    }

    const newBook = {
        id: Date.now(),
        title,
        author
    };

    books.push(newBook);
    return newBook;
}

function deleteBook(id) {
    const initialLength = books.length;
    books = books.filter(book => book.id !== Number(id));

    return books.length < initialLength;
}

function resetBooks() {
    books = [
        { id: 1, title: "Atomic Habits", author: "James Clear" },
        { id: 2, title: "The Alchemist", author: "Paulo Coelho" }
    ];
}

module.exports = {
    validateBook,
    getBooks,
    addBook,
    deleteBook,
    resetBooks
};