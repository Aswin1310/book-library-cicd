
pipeline {

    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }

    environment {

        BACKEND_IMAGE = 'aswinsdockerr/book-library-backend'
        FRONTEND_IMAGE = 'aswinsdockerr/book-library-frontend'

        DOCKER_CREDENTIALS = 'dockerhub-credentials'

        SSH_USER = 'deployer'
        SSH_KEY = '/var/lib/jenkins/.ssh/id_ed25519'

        // Staging VM5
        STAGING_HOST = '192.168.1.204'

        BLUE_PORT = '8083'
        GREEN_PORT = '8084'

        BLUE_DIR = '/home/deployer/book-library-staging'
        GREEN_DIR = '/home/deployer/book-library-green'

        BLUE_PROJECT = 'book-library-staging'
        GREEN_PROJECT = 'book-library-green'

        // HAProxy VM2
        HAPROXY_HOST = '192.168.1.200'
        HAPROXY_PORT = '8085'

        HAPROXY_SWITCH_SCRIPT = '/usr/local/sbin/book-library-switch'

        // Production VM6
        PRODUCTION_HOST = '192.168.1.205'
        PRODUCTION_PORT = '8083'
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
                      -v jenkins-npm-cache:/root/.npm \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci --no-audit && npm run test:coverage"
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
                      -v jenkins-npm-cache:/root/.npm \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci --no-audit && npm run lint"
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
                      -v jenkins-npm-cache:/root/.npm \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci --no-audit && npm run build"
                '''
            }
        }


        // ==========================================
        // 5. DEPENDENCY VULNERABILITY SCAN
        // ==========================================

        stage('Dependency Vulnerability Scan') {

            steps {

                sh '''
                    set -e

                    echo "Scanning backend dependencies..."

                    docker run --rm \
                      -v "$WORKSPACE/backend:/app" \
                      -v jenkins-npm-cache:/root/.npm \
                      -w /app \
                      node:22-alpine \
                      sh -c "
                        npm install -g npm@11 &&
                        npm ci --audit-level=high
                      "

                    echo "Scanning frontend dependencies..."

                    docker run --rm \
                      -v "$WORKSPACE/frontend:/app" \
                      -v jenkins-npm-cache:/root/.npm \
                      -w /app \
                      node:22-alpine \
                      sh -c "
                        npm install -g npm@11 &&
                        npm ci --audit-level=high
                      "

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

                    echo "Checking backend API..."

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
                    set -e

                    echo "Verifying backend production image..."

                    docker manifest inspect \
                      "$BACKEND_IMAGE:$IMAGE_TAG"

                    echo "Verifying frontend production image..."

                    docker manifest inspect \
                      "$FRONTEND_IMAGE:$IMAGE_TAG"

                    echo "Both production images are available."
                '''
            }
        }


        // ==========================================
        // 11. BLUE-GREEN DEPLOYMENT
        // ==========================================

        stage('Blue-Green Deployment') {

            when {
                branch 'develop'
            }

            steps {

                script {

                    sh '''
                        set -e

                        echo "======================================"
                        echo "STARTING BLUE-GREEN DEPLOYMENT"
                        echo "======================================"

                        echo "Checking currently active environment..."

                        ACTIVE=$(sudo "$HAPROXY_SWITCH_SCRIPT" status)

                        echo "Currently active: $ACTIVE"

                        if [ "$ACTIVE" = "blue" ]; then

                            TARGET="green"
                            TARGET_PORT="$GREEN_PORT"
                            TARGET_DIR="$GREEN_DIR"
                            TARGET_PROJECT="$GREEN_PROJECT"

                        elif [ "$ACTIVE" = "green" ]; then

                            TARGET="blue"
                            TARGET_PORT="$BLUE_PORT"
                            TARGET_DIR="$BLUE_DIR"
                            TARGET_PROJECT="$BLUE_PROJECT"

                        else

                            echo "Unknown active environment."
                            exit 1
                        fi

                        echo "======================================"
                        echo "TARGET ENVIRONMENT: $TARGET"
                        echo "IMAGE TAG: $IMAGE_TAG"
                        echo "======================================"

                        echo "Preparing deployment directory..."

                        ssh -i "$SSH_KEY" $SSH_OPTIONS \
                          "$SSH_USER@$STAGING_HOST" \
                          "mkdir -p '$TARGET_DIR'"

                        scp -i "$SSH_KEY" $SSH_OPTIONS \
                          compose.yaml \
                          "$SSH_USER@$STAGING_HOST:$TARGET_DIR/compose.yaml"

                        echo "Deploying new version to inactive environment..."

                        ssh -i "$SSH_KEY" $SSH_OPTIONS \
                          "$SSH_USER@$STAGING_HOST" \
                          "TARGET_DIR='$TARGET_DIR' TARGET_PORT='$TARGET_PORT' TARGET_PROJECT='$TARGET_PROJECT' IMAGE_TAG='$IMAGE_TAG' bash -s" <<'REMOTE'

                        set -e

                        cd "$TARGET_DIR"

                        export IMAGE_TAG
                        export APP_PORT="$TARGET_PORT"

                        echo "Pulling Docker images..."

                        docker compose \
                          -p "$TARGET_PROJECT" \
                          -f compose.yaml pull

                        echo "Starting inactive environment..."

                        docker compose \
                          -p "$TARGET_PROJECT" \
                          -f compose.yaml up -d --no-build

                        echo "Checking inactive environment health..."

                        HEALTHY=0

                        for attempt in $(seq 1 12); do

                            if curl -fsS \
                              "http://127.0.0.1:$TARGET_PORT/api/books" \
                              >/dev/null; then

                                HEALTHY=1
                                break
                            fi

                            sleep 5
                        done

                        if [ "$HEALTHY" -ne 1 ]; then

                            echo "Inactive environment health check failed."
                            exit 1
                        fi

                        echo "Inactive environment is healthy."

REMOTE

                        echo "Switching HAProxy traffic to $TARGET..."

                        if ! sudo "$HAPROXY_SWITCH_SCRIPT" "$TARGET"; then

                            echo "HAProxy switching failed."
                            exit 1
                        fi

                        echo "Testing application through HAProxy..."

                        SMOKE_TEST=0

                        for attempt in $(seq 1 12); do

                            if curl -fsS \
                              "http://$HAPROXY_HOST:$HAPROXY_PORT/api/books" \
                              >/dev/null; then

                                SMOKE_TEST=1
                                break
                            fi

                            sleep 5
                        done

                        if [ "$SMOKE_TEST" -ne 1 ]; then

                            echo "======================================"
                            echo "SMOKE TEST FAILED"
                            echo "ROLLING BACK TRAFFIC"
                            echo "======================================"

                            sudo "$HAPROXY_SWITCH_SCRIPT" "$ACTIVE"

                            echo "Traffic restored to $ACTIVE."

                            exit 1
                        fi

                        echo "======================================"
                        echo "BLUE-GREEN DEPLOYMENT SUCCESSFUL"
                        echo "======================================"

                        echo "Previous environment: $ACTIVE"
                        echo "New active environment: $TARGET"
                    '''
                }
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

                    echo "Testing HAProxy frontend..."

                    curl -fsS \
                      "http://$HAPROXY_HOST:$HAPROXY_PORT/" \
                      >/dev/null

                    echo "Frontend is responding."

                    echo "Testing Book Library API..."

                    curl -fsS \
                      "http://$HAPROXY_HOST:$HAPROXY_PORT/api/books"

                    echo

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
                        export APP_PORT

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

                echo "Docker storage after cleanup:"

                docker system df
            '''
        }
    }
}
