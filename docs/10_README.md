# Graduate Program Management System (GPMS)

## Overview

Graduate Program Management System (GPMS) is a web-based academic management platform designed to manage graduate program activities within universities.
The system provides a centralized platform for managing graduate students, supervisors, research documents, thesis workflows, defense processes, and administrative operations.
GPMS is designed with scalability in mind and supports multiple:

- Universities
- Faculties
- Departments
- User roles

## Main Objectives

The main objectives of GPMS are:

- Digitize graduate academic workflows.
- Reduce manual paperwork.
- Improve document tracking.
- Provide secure access based on user responsibilities.
- Maintain accurate academic records.
- Support future expansion to university-wide deployment.

# Features

## User Management

- User account management.
- Role assignment.
- Permission-based access control.
- Organizational access control.

## Academic Structure Management

The system manages:

- Universities.
- Faculties.
- Departments.
- Degrees.
- Educational Plans.
- Classes.
- Semesters.
- Subjects.

## Student Management

GPMS supports:

- Student information management.
- Student programs.
- Supervisor assignment.
- Academic status tracking.

## Research Management

The system manages:

- Research suggestion forms.
- Suggested topics.
- Suggested supervisors.
- Committee decisions.
- Thesis proposals.
- Research progress reports.

## Thesis Defense Management

The system supports:

- Verification forms.
- Defense referees.
- Defense participants.
- Defense evaluations.
- Evaluation criteria.
- Evaluation scores.

## Document Management

The system manages:

- Proposal documents.
- Thesis documents.
- Library approvals.
- Thesis checklist.

## Reporting

The system provides:

- Academic reports.
- Student statistics.
- Department reports.
- Defense reports.
- Document status reports.

# Technologies

## Frontend

- HTML5
- CSS3
- Tailwind css
- JavaScript
- React.js

## Backend

- PHP + LARAVEL

## Database

- MySQL

# System Architecture

GPMS follows a three-layer architecture:
Frontend
↓
Backend API
↓
MySQL Database

# Security Features

The system includes:

- Secure authentication.
- Password hashing.
- Role-Based Access Control (RBAC).
- Permission checking.
- SQL injection prevention.
- Secure file upload handling.

# User Roles

The system supports different levels of users:

## University Administrator

Responsible for:

- University-level management.
- User administration.
- System-wide operations.

## Faculty Administrator

Responsible for:

- Faculty-level operations.
- Department management.
- Academic monitoring.

## Department Administrator

Responsible for:

- Department-level activities.
- Student and teacher management.

## Teaching Administration

Responsible for:

- Graduate program workflows.
- Research documents.
- Academic procedures.

## Supervisor Teacher

Responsible for:

- Assigned students.
- Research progress.
- Supervisor activities.

# Multilingual Support

GPMS supports:

- Dari language.
- Pashto language.

The system supports:

- Right-To-Left (RTL) layout.
- Language switching.
- Localized user interface.

# Installation Guide

## Requirements

Before installation, install:

- PHP + LARAVEL
- MySQL
- Node.js
- npm
- Web server (Apache/Nginx)

# Database Setup

1. Create MySQL database.
   Example:

```
CREATE DATABASE gpms;
```

2. Import the database schema.
3. Configure database connection settings.

# Backend Setup

Navigate to backend:

```
cd backend
```

Configure database credentials.
Start the PHP server.

# Frontend Setup

Navigate to frontend:

```
cd frontend
```

Install dependencies:

```
npm install
```

Run development server:

```
npm start
```

# Project Structure

```
GPMS/
│
├── frontend/
│   ├── components/
│   ├── pages/
│   ├── services/
│   └── languages/
├── backend/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   └── config/
│
└── database/
    └── schema.sql
```

# Development Guidelines

When contributing to GPMS:

- Follow the approved ERD.
- Do not create duplicate data.
- Maintain database integrity.
- Follow RBAC rules.
- Write clean and maintainable code.
- Test new features before integration.

# Future Improvements

Possible future enhancements:

- Student portal.
- Mobile application.
- Digital signatures.
- AI-assisted research features.
- Advanced analytics.
- Integration with university systems.

# License

This project is developed as a professional academic software project by shuTech Team.
