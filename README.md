# İzlem

A behaviour-tracking and school management platform for Turkish schools
(Turkish and English UI). Several schools share one installation, and each
school sees only its own data.

## What it does

- **Teachers** log discipline incidents ("Late to Class", "Disruptive
  Behavior") and praise ("Leadership") against students.
- **Hallway tracking:** when a teacher removes a student from the lesson, the
  incident is *dispatched* to guidance. A guide teacher must mark it
  *received* within 15 minutes, or it becomes *unaccounted* and raises a live
  alarm.
- **Escalation rules:** each school sets thresholds per category and
  semester (e.g. 3rd late → warning, 5th → notify parent, 10th → detention).
  Reaching one creates an action for the guide to follow up and resolve.
- **Parents** get email notifications, see their child's record, and can chat
  with teachers during working hours.
- **Admins** approve new accounts and manage semesters, categories, rules and
  a dashboard.

## Stack

| Part | Tech |
| --- | --- |
| [`izlem-backend`](izlem-backend) | NestJS 10, Prisma + Postgres, Redis/Bull, Socket.IO |
| [`izlem-frontend`](izlem-frontend) | Angular 19 (standalone components, signals), Tailwind |

## Run locally

1. Start the backend: see [izlem-backend/README.md](izlem-backend/README.md).
2. Start the frontend:

   ```bash
   cd izlem-frontend
   npm install
   npm start        # http://localhost:4200, talks to http://localhost:3000/api
   ```

3. Log in with a seeded account, e.g. `teacher@izlem.com` / `password123`.
