```groovy
pipeline {

    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
    }

    environment {

        BACKEND_IMAGE = 'aswinsdockerr/book-library-backend'
        FRONTEND_IMAGE = 'aswinsdockerr/book-library-frontend'

        DOCKER_CREDENTIALS = 'dockerhub-credentials'

        SSH_USER = 'deployer'
        SSH_KEY = '/var/lib/jenkins/.ssh/id_ed25519'

        STAGING_HOST = '192.168.1.204'
        PRODUCTION_HOST = '192.168.1.205'

        STAGING_PORT = '8083'
        PRODUCTION_PORT = '8083'

        STAGING_DIR = '/home/deployer/book-library-staging'
        PRODUCTION_DIR = '/home/deployer/book-library-production'

        SSH_OPTIONS = '-o StrictHostKeyChecking=yes'
    }

    stages {

        // ==========================================
        // 1. CHECKOUT
        // ==========================================

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    echo "Building branch: ${env.BRANCH_NAME}"
                    echo "Commit: ${env.GIT_COMMIT}"
                }
            }
        }


        // ==========================================
        // 2. BACKEND TESTING + COVERAGE
        // ==========================================

        stage('Backend Tests and Coverage') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm run test:coverage"
                '''
            }
        }


        // ==========================================
        // 3. FRONTEND LINT
        // ==========================================

        stage('Frontend Lint') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm run lint"
                '''
            }
        }


        // ==========================================
        // 4. FRONTEND BUILD VALIDATION
        // ==========================================

        stage('Frontend Build Validation') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm run build"
                '''
            }
        }


        // ==========================================
        // 5. DEPENDENCY VULNERABILITY SCAN
        // ==========================================

        stage('Dependency Vulnerability Scan') {
            steps {
                sh '''
                    echo "Scanning backend dependencies..."

                    docker run --rm \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm audit --audit-level=high"

                    echo "Scanning frontend dependencies..."

                    docker run --rm \
                      -v "$WORKSPACE/frontend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm audit --audit-level=high"

                    echo "Dependency vulnerability scan completed."
                '''
            }
        }


        // ==========================================
        // 6. GENERATE IMMUTABLE IMAGE TAG
        // ==========================================

        stage('Generate Image Tag') {

            when {
                anyOf {
                    branch 'develop'
                    branch 'main'
                }
            }

            steps {
                script {

                    env.IMAGE_TAG = sh(
                        script: "git rev-parse --short=12 'HEAD^{tree}'",
                        returnStdout: true
                    ).trim()

                    echo "Immutable Image Tag: ${env.IMAGE_TAG}"
                }
            }
        }


        // ==========================================
        // 7. BUILD DOCKER IMAGES
        // ==========================================

        stage('Build Docker Images') {

            when {
                branch 'develop'
            }

            steps {
                sh '''
                    docker build \
                      -t "$BACKEND_IMAGE:$IMAGE_TAG" \
                      ./backend

                    docker build \
                      -t "$FRONTEND_IMAGE:$IMAGE_TAG" \
                      ./frontend
                '''
            }
        }


        // ==========================================
        // 8. DOCKER IMAGE TESTING
        // ==========================================

        stage('Docker Image Testing') {

            when {
                branch 'develop'
            }

            steps {
                sh '''
                    set -e

                    NETWORK="book-library-test-network"

                    cleanup() {
                        docker rm -f book-backend-test book-frontend-test 2>/dev/null || true
                        docker network rm "$NETWORK" 2>/dev/null || true
                    }

                    cleanup

                    trap cleanup EXIT

                    docker network create "$NETWORK"

                    echo "Starting backend test container..."

                    docker run -d \
                      --name book-backend-test \
                      --network "$NETWORK" \
                      --network-alias backend \
                      "$BACKEND_IMAGE:$IMAGE_TAG"

                    echo "Starting frontend test container..."

                    docker run -d \
                      --name book-frontend-test \
                      --network "$NETWORK" \
                      -p 8084:80 \
                      "$FRONTEND_IMAGE:$IMAGE_TAG"

                    echo "Checking frontend..."

                    FRONTEND_READY=0

                    for attempt in $(seq 1 12); do

                        if curl -fsS http://localhost:8084/ >/dev/null; then
                            FRONTEND_READY=1
                            break
                        fi

                        sleep 5
                    done

                    if [ "$FRONTEND_READY" -ne 1 ]; then
                        echo "Frontend image test failed."
                        exit 1
                    fi

                    echo "Frontend is responding."

                    echo "Checking backend API through Nginx..."

                    API_READY=0

                    for attempt in $(seq 1 12); do

                        if curl -fsS http://localhost:8084/api/books >/dev/null; then
                            API_READY=1
                            break
                        fi

                        sleep 5
                    done

                    if [ "$API_READY" -ne 1 ]; then
                        echo "Backend API test failed."
                        exit 1
                    fi

                    echo "Backend API is responding through Nginx."

                    echo "Docker image tests passed."
                '''
            }
        }


        // ==========================================
        // 9. PUSH IMAGES TO DOCKER HUB
        // ==========================================

        stage('Push Docker Images') {

            when {
                branch 'develop'
            }

            steps {

                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKER_CREDENTIALS}",
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )
                ]) {

                    sh '''
                        set +x

                        trap 'docker logout >/dev/null 2>&1 || true' EXIT

                        echo "$DOCKERHUB_TOKEN" | docker login \
                          -u "$DOCKERHUB_USER" \
                          --password-stdin

                        docker push "$BACKEND_IMAGE:$IMAGE_TAG"

                        docker push "$FRONTEND_IMAGE:$IMAGE_TAG"
                    '''
                }
            }
        }


        // ==========================================
        // 10. VERIFY IMAGES FOR PRODUCTION
        // ==========================================

        stage('Verify Promoted Images') {

            when {
                branch 'main'
            }

            steps {
                sh '''
                    docker manifest inspect \
                      "$BACKEND_IMAGE:$IMAGE_TAG"

                    docker manifest inspect \
                      "$FRONTEND_IMAGE:$IMAGE_TAG"

                    echo "Both previously built images are available."
                '''
            }
        }


        // ==========================================
        // 11. DEPLOY TO STAGING
        // ==========================================

        stage('Deploy to Staging') {

            when {
                branch 'develop'
            }

            steps {

                sh '''
                    set -e

                    ssh -i "$SSH_KEY" $SSH_OPTIONS \
                      "$SSH_USER@$STAGING_HOST" \
                      "mkdir -p '$STAGING_DIR'"

                    scp -i "$SSH_KEY" $SSH_OPTIONS \
                      compose.yaml \
                      "$SSH_USER@$STAGING_HOST:$STAGING_DIR/compose.yaml"

                    ssh -i "$SSH_KEY" $SSH_OPTIONS \
                      "$SSH_USER@$STAGING_HOST" \
                      "APP_PORT='$STAGING_PORT' IMAGE_TAG='$IMAGE_TAG' bash -s" <<'REMOTE'

                    set -e

                    cd "$HOME/book-library-staging"

                    PREVIOUS_TAG=""

                    if [ -f .last_successful_tag ]; then
                        PREVIOUS_TAG=$(cat .last_successful_tag)
                    fi

                    deploy_version() {

                        VERSION="$1"

                        export IMAGE_TAG="$VERSION"
                        export APP_PORT="$APP_PORT"

                        docker compose \
                          -p book-library-staging \
                          -f compose.yaml pull

                        docker compose \
                          -p book-library-staging \
                          -f compose.yaml up -d --no-build
                    }

                    health_check() {

                        for attempt in $(seq 1 12); do

                            if curl -fsS \
                              "http://127.0.0.1:$APP_PORT/api/books" \
                              >/dev/null; then

                                echo "Application health check passed."
                                return 0
                            fi

                            sleep 5
                        done

                        return 1
                    }

                    echo "Deploying version: $IMAGE_TAG"

                    if deploy_version "$IMAGE_TAG" && health_check; then

                        echo "$IMAGE_TAG" > .last_successful_tag

                        echo "Staging deployment successful."

                    else

                        echo "Staging deployment failed."

                        if [ -n "$PREVIOUS_TAG" ]; then

                            echo "Rolling back to: $PREVIOUS_TAG"

                            deploy_version "$PREVIOUS_TAG"

                            if health_check; then
                                echo "Staging rollback successful."
                            else
                                echo "CRITICAL: Staging rollback health check failed."
                            fi

                        else

                            echo "No previous version available for rollback."

                        fi

                        exit 1
                    fi

REMOTE
                '''
            }
        }


        // ==========================================
        // 12. STAGING SMOKE TESTING
        // ==========================================

        stage('Staging Smoke Testing') {

            when {
                branch 'develop'
            }

            steps {

                sh '''
                    set -e

                    echo "Checking staging frontend..."

                    curl -fsS \
                      "http://$STAGING_HOST:$STAGING_PORT/"

                    echo "Checking staging API..."

                    curl -fsS \
                      "http://$STAGING_HOST:$STAGING_PORT/api/books"

                    echo "Staging smoke testing passed."
                '''
            }
        }


        // ==========================================
        // 13. PRODUCTION APPROVAL
        // ==========================================

        stage('Production Approval') {

            when {
                branch 'main'
            }

            steps {

                timeout(time: 15, unit: 'MINUTES') {

                    input(
                        message: "Deploy Book Library image ${env.IMAGE_TAG} to PRODUCTION?",
                        ok: 'Approve Production Deployment'
                    )
                }
            }
        }


        // ==========================================
        // 14. DEPLOY TO PRODUCTION
        // ==========================================

        stage('Deploy to Production') {

            when {
                branch 'main'
            }

            steps {

                sh '''
                    set -e

                    ssh -i "$SSH_KEY" $SSH_OPTIONS \
                      "$SSH_USER@$PRODUCTION_HOST" \
                      "mkdir -p '$PRODUCTION_DIR'"

                    scp -i "$SSH_KEY" $SSH_OPTIONS \
                      compose.yaml \
                      "$SSH_USER@$PRODUCTION_HOST:$PRODUCTION_DIR/compose.yaml"

                    ssh -i "$SSH_KEY" $SSH_OPTIONS \
                      "$SSH_USER@$PRODUCTION_HOST" \
                      "APP_PORT='$PRODUCTION_PORT' IMAGE_TAG='$IMAGE_TAG' bash -s" <<'REMOTE'

                    set -e

                    cd "$HOME/book-library-production"

                    PREVIOUS_TAG=""

                    if [ -f .last_successful_tag ]; then
                        PREVIOUS_TAG=$(cat .last_successful_tag)
                    fi

                    deploy_version() {

                        VERSION="$1"

                        export IMAGE_TAG="$VERSION"
                        export APP_PORT="$APP_PORT"

                        docker compose \
                          -p book-library-production \
                          -f compose.yaml pull

                        docker compose \
                          -p book-library-production \
                          -f compose.yaml up -d --no-build
                    }

                    health_check() {

                        for attempt in $(seq 1 12); do

                            if curl -fsS \
                              "http://127.0.0.1:$APP_PORT/api/books" \
                              >/dev/null; then

                                echo "Production health check passed."
                                return 0
                            fi

                            sleep 5
                        done

                        return 1
                    }

                    echo "Deploying production version: $IMAGE_TAG"

                    if deploy_version "$IMAGE_TAG" && health_check; then

                        echo "$IMAGE_TAG" > .last_successful_tag

                        echo "Production deployment successful."

                    else

                        echo "Production deployment failed."

                        if [ -n "$PREVIOUS_TAG" ]; then

                            echo "Rolling back to: $PREVIOUS_TAG"

                            deploy_version "$PREVIOUS_TAG"

                            if health_check; then
                                echo "Production rollback successful."
                            else
                                echo "CRITICAL: Production rollback health check failed."
                            fi

                        else

                            echo "No previous version available for rollback."

                        fi

                        exit 1
                    fi

REMOTE
                '''
            }
        }

    }


    // ==========================================
    // 15. PIPELINE RESULT AND DOCKER CLEANUP
    // ==========================================

    post {

        success {

            echo '''
            ======================================
            PIPELINE COMPLETED SUCCESSFULLY
            ======================================
            '''
        }

        failure {

            echo '''
            ======================================
            PIPELINE FAILED - CHECK LOGS
            ======================================
            '''
        }

        always {

            echo 'Starting Docker cleanup...'

            sh '''
                echo "Removing dangling Docker images..."

                docker image prune -f || true

                echo "Removing unused Docker build cache..."

                docker builder prune -f || true

                echo "Docker storage after cleanup:"

                docker system df
            '''
        }
    }
}
```