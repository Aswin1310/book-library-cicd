pipeline {

    agent any

    options {
        timestamps()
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
        // 2. BACKEND TESTING
        // ==========================================

        stage('Backend Tests') {

            steps {

                sh '''
                    docker run --rm \
                      -v "$WORKSPACE/backend:/app" \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm test"
                '''

            }
        }


        // ==========================================
        // 3. FRONTEND CODE QUALITY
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
        // 5. GENERATE IMMUTABLE IMAGE TAG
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
        // 6. BUILD AND PUSH DOCKER IMAGES
        // Only develop builds images
        // ==========================================

        stage('Build and Push Docker Images') {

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

                        echo "$DOCKERHUB_TOKEN" | docker login \
                          -u "$DOCKERHUB_USER" \
                          --password-stdin

                        docker build \
                          -t "$BACKEND_IMAGE:$IMAGE_TAG" \
                          ./backend

                        docker build \
                          -t "$FRONTEND_IMAGE:$IMAGE_TAG" \
                          ./frontend

                        docker push "$BACKEND_IMAGE:$IMAGE_TAG"
                        docker push "$FRONTEND_IMAGE:$IMAGE_TAG"

                        docker logout
                    '''

                }

            }
        }


        // ==========================================
        // 7. VERIFY IMAGES FOR PRODUCTION
        // Main must reuse develop images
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
        // 8. DEPLOY TO STAGING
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

                            echo "Waiting for application..."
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
        // 9. PRODUCTION APPROVAL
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
        // 10. DEPLOY TO PRODUCTION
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

                            echo "Waiting for application..."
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
    // 11. PIPELINE RESULT
    // ==========================================

    post {

        success {

            echo '======================================'
            echo 'PIPELINE COMPLETED SUCCESSFULLY'
            echo '======================================'

        }

        failure {

            echo '======================================'
            echo 'PIPELINE FAILED - CHECK LOGS'
            echo '======================================'

        }

        always {

            sh '''
                docker image prune -f || true
            '''

        }

    }

}