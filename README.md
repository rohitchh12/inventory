# Inventory

A collection of React and Express projects focused on inventory, stock, authentication, and tracking workflows.

`my-app` is the main functioning application. The other directories contain smaller practice apps. `dynamic` and `dynamicv2` demonstrate how to build a dynamic app, with `dynamicv2` focusing on authentication. We plan to bring that functionality into `my-app`.

The projects are independent Vite applications with Node.js backends and PostgreSQL databases. Most directories can be run separately.

## Projects

| Directory | Description |
| --- | --- |
| `my-app` | Main functioning inventory application with materials, consumption, stock, and machine or metal tracking |
| `dynamic` | Practice app demonstrating dynamic application behavior |
| `dynamicv2` | Practice app demonstrating a dynamic app based on authentication |
| Other directories | Smaller practice apps and an earlier backup |

## Tech Stack

- React
- Vite
- React Router
- Tailwind CSS
- Node.js
- Express
- PostgreSQL
- JWT authentication

## Prerequisites

- Node.js 18 or newer
- npm
- PostgreSQL

## Getting Started

Choose one project directory and install its dependencies:

```bash
cd my-app
npm install
```

Create the required environment variables before starting the backend. A typical PostgreSQL configuration is:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=your_database
DB_USER=your_username
DB_PASSWORD=your_password
```

Start the backend in a separate terminal:

```bash
npm run server
```

Start the frontend:

```bash
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`.

Project directories use different backend ports. Check the relevant `server/server.js` or `Server/server.js` file before running a project.

## Available Scripts

Run these commands from inside a project directory:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create a production build |
| `npm run lint` | Run the configured linter |
| `npm run preview` | Preview the production build locally |
| `npm run server` | Start the Express server when the project provides it |

## Database Setup

Create a PostgreSQL database and update the environment variables used by `server/db.js` or `Server/db.js`.

A SQL file with core commands for managing the inventory will be added to this repository. The backend projects may also have project-specific table expectations, so review the database query files in the selected project before starting it.

## Notes

- This is a practice and experimentation repository; project structure and implementations vary between directories.
- Do not commit real database passwords, JWT secrets, or other credentials.
- Ports and environment variable names differ between projects, so run each project independently.

## Contributing

Fork the repository, create a branch, make your changes, and open a pull request.
