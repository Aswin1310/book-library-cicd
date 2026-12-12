import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "/api/books";

function App() {
  const [books, setBooks] = useState([]);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [search, setSearch] = useState("");

  // Fetch books from backend
  const fetchBooks = async () => {
    const response = await fetch(API_URL);
    const data = await response.json();
    setBooks(data);
  };

useEffect(() => {
  const loadBooks = async () => {
    const response = await fetch(API_URL);
    const data = await response.json();
    setBooks(data);
  };

  loadBooks();
}, []);

  // Add book
  const addBook = async (e) => {
    e.preventDefault();

    if (!title.trim() || !author.trim()) return;

    await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title, author }),
    });

    setTitle("");
    setAuthor("");
    fetchBooks();
  };

  // Delete book
  const deleteBook = async (id) => {
    await fetch(`${API_URL}/${id}`, {
      method: "DELETE",
    });

    fetchBooks();
  };

  const filteredBooks = books.filter((book) =>
    `${book.title} ${book.author}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="container">
      <h1>📚 Book Library</h1>
      <p>Manage your personal book collection</p>

      <form onSubmit={addBook}>
        <input
          type="text"
          placeholder="Book title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <input
          type="text"
          placeholder="Author name"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
        />

        <button type="submit">Add Book</button>
      </form>

      <input
        className="search"
        type="text"
        placeholder="Search books..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <h2>Available Books ({filteredBooks.length})</h2>

      {filteredBooks.map((book) => (
        <div className="book-card" key={book.id}>
          <div>
            <h3>{book.title}</h3>
            <p>Author: {book.author}</p>
          </div>

          <button onClick={() => deleteBook(book.id)}>
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}

export default App;