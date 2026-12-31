# Course library

`library.enc.json` holds WEFIK's own courses: lessons, video links and quizzes with their answers. It is encrypted
(AES-256-GCM) because this repository can be read by others.

The server opens it once per version, after a deploy, and puts the courses into the WEFIK company. The key is kept by
wefik.in and is never written here. See `src/modules/learning/learning-library.service.ts`.
