import { useState } from "react";

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    try {
      const response = await fetch("http://localhost:5002/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (data.success) {
        // Pass the user info up to App.jsx
        onLoginSuccess(data.user);
      } else {
        setError(data.message || "Login failed");
      }
    } catch (err) {
      setError("Cannot connect to server");
    }
  }

  return (
    <div style={{ margin: "30px" }}>
      <h2>Login</h2>
      {error && <p style={{ color: "red" }}>{error}</p>}

      <form onSubmit={handleLogin}>
        <div>
          <label>Username: </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="user1 / user2 / user3"
            required
          />
        </div>
        <br />
        <div>
          <label>Password: </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="111 / 222 / 333"
            required
          />
        </div>
        <br />
        <button type="submit">Sign In</button>
      </form>

      <hr />
      <small>
        <strong>Available Users:</strong>
        <br />user1 / 111 (Sees only Home)
        <br />user2 / 222 (Sees only Materials)
        <br />user3 / 333 (Sees both)
      </small>
    </div>
  );
}