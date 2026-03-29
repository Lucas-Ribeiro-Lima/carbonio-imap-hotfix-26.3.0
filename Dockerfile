FROM node:18-alpine

WORKDIR /usr/bin/app

COPY . .

EXPOSE 9993

CMD ["npm", "run", "main"]
