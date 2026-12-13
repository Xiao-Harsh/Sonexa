# Build stage
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn dependency:go-offline -B
COPY src ./src
RUN mvn package -DskipTests -B

# Run stage
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app
COPY --from=build /app/target/backend-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 10000 8080
ENV SPRING_PROFILES_ACTIVE=prod
COPY keepalive.sh .
RUN sed -i 's/\r$//' keepalive.sh
ENTRYPOINT ["sh", "./keepalive.sh"]
