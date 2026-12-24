// 홈페이지 프로젝트(seongwoo_homepage) Jenkinsfile과 같은 패턴: 빌드는 spot-agent에서 해서
// Harbor로 푸시하고, 재배포는 onprem-watchtower-trigger 에이전트가 배포 서버의 Watchtower HTTP
// API를 호출해서 시킨다 — Jenkins가 배포 서버에 SSH로 들어가는 과정 자체가 없다.
// 이 레포는 모노레포라 이미지가 api/web 두 개라는 점만 홈페이지 패턴과 다르다.
def SPOT_AGENT_LABEL = 'spot-agent'
def ONPREM_WATCHTOWER_TRIGGER_AGENT_LABEL = 'onprem-watchtower-trigger'
def PRIMARY_BUILDX_BUILDER = 'default'
def FALLBACK_BUILDX_BUILDER = 'multiarch-builder'
def WEBHOOK_TRIGGER_TOKEN_CREDENTIAL_ID = 'GITHUB_WEBHOOK_TRIGGER_TOKEN'
def REPO_SLUG = 'swtae0214/Nangman-Bluprif'
def MAIN_BRANCH_REF = 'refs/heads/main'
def DEFAULT_REPO_HTTP_URL = 'https://github.com/swtae0214/Nangman-Bluprif.git'

pipeline {
    agent none

    triggers {
        GenericTrigger(
            genericVariables: [
                [key: 'GIT_REF', value: '$.ref', defaultValue: ''],
                [key: 'REPO_URL', value: '$.repository.clone_url', defaultValue: ''],
                [key: 'BEFORE_SHA', value: '$.before', defaultValue: ''],
                [key: 'AFTER_SHA', value: '$.after', defaultValue: '']
            ],
            tokenCredentialId: WEBHOOK_TRIGGER_TOKEN_CREDENTIAL_ID,
            causeString: 'Nangman-Bluprif main push detected',
            regexpFilterText: '$REPO_URL $GIT_REF',
            regexpFilterExpression: ".*${REPO_SLUG}.* ${MAIN_BRANCH_REF}",
            printContributedVariables: true,
            printPostContent: true
        )
    }

    environment {
        HARBOR_URL = 'harbor.nangman.cloud'
        HARBOR_PROJECT = 'nangman-bluprif'
        HARBOR_CREDS_ID = 'NANGMAN_ARCHLAB_HARBOR_ROBOT_ACCOUNT'
        WATCHTOWER_URL = 'http://172.16.0.9:18082'
        WATCHTOWER_TOKEN = credentials('NANGMAN_ARCHLAB_WATCHTOWER_TOKEN')
        APP_HEALTH_URL = 'http://172.16.0.9:3000'
        // main.ts에서 setGlobalPrefix('api/v1')을 거니까, 실제 헬스체크는 app.controller.ts의
        // GET /health가 아니라 GET /api/v1/health로 붙는다.
        API_HEALTH_URL = 'http://172.16.0.9:4000/api/v1/health'
        DEPLOY_TIMEOUT_SECONDS = '180'
        CI = 'true'
        DOCKER_BUILDKIT = '1'
        DOCKER_CLI_EXPERIMENTAL = 'enabled'
        PLATFORMS = 'linux/amd64,linux/arm64'
    }

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
        timeout(time: 60, unit: 'MINUTES')
        timestamps()
        ansiColor('xterm')
    }

    stages {
        stage('Validate And Build On Spot') {
            agent { label SPOT_AGENT_LABEL }
            stages {
                stage('Checkout') {
                    steps {
                        checkout scm
                    }
                }

                stage('Initialize') {
                    steps {
                        script {
                            sh 'git fetch --all --tags --prune'

                            if (env.AFTER_SHA?.trim()) {
                                sh """
                                    if git cat-file -e ${env.AFTER_SHA}^{commit} >/dev/null 2>&1; then
                                        git checkout ${env.AFTER_SHA}
                                    fi
                                """
                            }

                            env.FULL_SHA = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                            env.SHORT_SHA = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim()
                            env.BUILD_TIMESTAMP = sh(script: 'date -u +%Y-%m-%dT%H:%M:%SZ', returnStdout: true).trim()
                            env.IMAGE_TAG = "v${env.BUILD_NUMBER}"
                            env.API_IMAGE_REPO = "${env.HARBOR_URL}/${env.HARBOR_PROJECT}/nangman-bluprif-api"
                            env.WEB_IMAGE_REPO = "${env.HARBOR_URL}/${env.HARBOR_PROJECT}/nangman-bluprif-web"
                            env.DEPLOY_REQUIRED = 'true'
                            env.FAILURE_CATEGORY = 'build'
                            env.FAILURE_STAGE = 'Initialize'
                            env.FAILURE_REASON = '초기화 단계에서 실패했습니다.'

                            def diffLabel = 'HEAD^..HEAD'
                            def changedFilesText = ''
                            if (env.BEFORE_SHA?.trim() && env.AFTER_SHA?.trim()) {
                                def canDiff = sh(
                                    script: "git cat-file -e ${env.BEFORE_SHA}^{commit} >/dev/null 2>&1 && git cat-file -e ${env.AFTER_SHA}^{commit} >/dev/null 2>&1",
                                    returnStatus: true
                                ) == 0
                                if (canDiff) {
                                    diffLabel = "${env.BEFORE_SHA.take(12)}..${env.AFTER_SHA.take(12)}"
                                    changedFilesText = sh(script: "git diff --name-only ${env.BEFORE_SHA} ${env.AFTER_SHA}", returnStdout: true).trim()
                                }
                            } else if (sh(script: 'git rev-parse HEAD^ >/dev/null 2>&1', returnStatus: true) == 0) {
                                changedFilesText = sh(script: 'git diff --name-only HEAD^ HEAD', returnStdout: true).trim()
                            } else {
                                diffLabel = 'full-tree'
                                changedFilesText = sh(script: 'git ls-tree --name-only -r HEAD', returnStdout: true).trim()
                            }

                            currentBuild.displayName = "#${env.BUILD_NUMBER} ${env.SHORT_SHA}"
                            currentBuild.description = "main -> ${env.IMAGE_TAG}"

                            echo "Repository: ${env.REPO_URL ?: DEFAULT_REPO_HTTP_URL}"
                            echo "Branch ref: ${env.GIT_REF ?: MAIN_BRANCH_REF}"
                            echo "Commit: ${env.FULL_SHA}"
                            echo "Diff scope: ${diffLabel}"
                            echo "Changed files: ${changedFilesText ?: '(none)'}"
                            echo "Image repositories: ${env.API_IMAGE_REPO}, ${env.WEB_IMAGE_REPO}"
                        }
                    }
                }

                stage('Install Dependencies') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'quality'
                            env.FAILURE_STAGE = 'Install Dependencies'
                            env.FAILURE_REASON = '의존성 설치에 실패했습니다.'
                        }
                        sh '''
                            set -eu
                            node --version
                            corepack --version
                            corepack enable
                            pnpm --version
                            pnpm install --frozen-lockfile
                            # @nangman/shared-types는 tsc로 빌드된 dist/를 통해 main/types가 해석되는
                            # 패키지라, 방금 clone한 깨끗한 워크스페이스에선 이걸 먼저 안 하면 web/api
                            # 테스트·빌드가 "Failed to resolve entry for package" 에러로 실패한다.
                            pnpm --filter @nangman/shared-types build
                            # Prisma Client도 마찬가지 — apps/api/src/generated/prisma가 미리 생성돼
                            # 있어야 타입이 해석되고, 없으면 eslint가 Prisma 관련 코드 전체를
                            # "no-unsafe-*"로 오탐한다. DB 연결 없이도 스키마만으로 생성 가능하다.
                            # prisma.config.ts가 generate 시점에도 DATABASE_URL이 "존재"하는지부터
                            # 검사한다(실제 접속은 안 함) — CI엔 진짜 DB가 없으니 더미 값만 준다.
                            DATABASE_URL="postgresql://ci:ci@localhost:5432/ci" pnpm --filter @nangman/api exec prisma generate
                        '''
                    }
                }

                stage('Test / Lint / Build') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'quality'
                            env.FAILURE_STAGE = 'Test / Lint / Build'
                            env.FAILURE_REASON = '테스트, 린트 또는 빌드 검증에 실패했습니다.'
                        }
                        sh '''
                            set -eu
                            pnpm test
                            pnpm lint
                            pnpm build
                        '''
                    }
                }

                stage('SonarQube Analysis') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'quality'
                            env.FAILURE_STAGE = 'SonarQube Analysis'
                            env.FAILURE_REASON = 'SonarQube 코드 분석에 실패했습니다.'
                        }
                        sh 'pnpm test:cov'
                        script {
                            def scannerHome = tool 'SonarScanner'
                            withSonarQubeEnv('sonarqube') {
                                sh "${scannerHome}/bin/sonar-scanner"
                            }
                        }
                    }
                }

                stage('Quality Gate') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'quality'
                            env.FAILURE_STAGE = 'Quality Gate'
                            env.FAILURE_REASON = 'SonarQube Quality Gate를 통과하지 못했습니다.'
                        }
                        timeout(time: 5, unit: 'MINUTES') {
                            waitForQualityGate abortPipeline: true
                        }
                    }
                }

                stage('Setup Buildx') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'build'
                            env.FAILURE_STAGE = 'Setup Buildx'
                            env.FAILURE_REASON = 'Docker buildx 초기화에 실패했습니다.'
                        }
                        sh """
                            docker buildx version

                            if docker buildx inspect ${PRIMARY_BUILDX_BUILDER} >/dev/null 2>&1; then
                                docker buildx use ${PRIMARY_BUILDX_BUILDER}
                                docker buildx inspect ${PRIMARY_BUILDX_BUILDER} --bootstrap
                            else
                                if docker buildx inspect ${FALLBACK_BUILDX_BUILDER} >/dev/null 2>&1; then
                                    docker buildx use ${FALLBACK_BUILDX_BUILDER}
                                else
                                    docker buildx create --name ${FALLBACK_BUILDX_BUILDER} --use --platform "\$PLATFORMS"
                                fi

                                docker buildx inspect ${FALLBACK_BUILDX_BUILDER} --bootstrap
                            fi
                        """
                    }
                }

                stage('Docker Build & Push') {
                    options {
                        timeout(time: 45, unit: 'MINUTES')
                    }
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'build'
                            env.FAILURE_STAGE = 'Docker Build & Push'
                            env.FAILURE_REASON = 'Docker 이미지 빌드 또는 Harbor 푸시에 실패했습니다.'

                            withCredentials([
                                usernamePassword(
                                    credentialsId: env.HARBOR_CREDS_ID,
                                    usernameVariable: 'HARBOR_USERNAME',
                                    passwordVariable: 'HARBOR_PASSWORD'
                                )
                            ]) {
                                sh 'echo "$HARBOR_PASSWORD" | docker login "$HARBOR_URL" -u "$HARBOR_USERNAME" --password-stdin'
                                try {
                                    // api, web 각각 — Dockerfile은 다르지만 빌드 컨텍스트는 모노레포 루트(docker-compose.prod.yml과 동일).
                                    [
                                        [name: 'api', dockerfile: 'apps/api/Dockerfile', repo: env.API_IMAGE_REPO],
                                        [name: 'web', dockerfile: 'apps/web/Dockerfile', repo: env.WEB_IMAGE_REPO],
                                    ].each { svc ->
                                        def version = "${svc.repo}:${env.IMAGE_TAG}"
                                        def latest = "${svc.repo}:latest"
                                        def cache = "${svc.repo}:buildcache"
                                        def cacheFromArg = sh(
                                            script: "docker buildx imagetools inspect ${cache} >/dev/null 2>&1",
                                            returnStatus: true
                                        ) == 0 ? "--cache-from type=registry,ref=${cache}" : ""

                                        sh """
                                            docker buildx build \\
                                                --file ${svc.dockerfile} \\
                                                --platform ${env.PLATFORMS} \\
                                                --tag ${version} \\
                                                --tag ${latest} \\
                                                ${cacheFromArg} \\
                                                --cache-to type=registry,ref=${cache},mode=max \\
                                                --label org.opencontainers.image.created=${env.BUILD_TIMESTAMP} \\
                                                --label org.opencontainers.image.revision=${env.FULL_SHA} \\
                                                --label org.opencontainers.image.source=${DEFAULT_REPO_HTTP_URL} \\
                                                --label org.opencontainers.image.version=${env.IMAGE_TAG} \\
                                                --pull \\
                                                --push \\
                                                --progress=plain \\
                                                .
                                        """
                                    }
                                } finally {
                                    sh 'docker logout "$HARBOR_URL"'
                                }
                            }
                        }
                    }
                }

                stage('Verify Images') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'build'
                            env.FAILURE_STAGE = 'Verify Images'
                            env.FAILURE_REASON = 'Harbor에 푸시된 이미지 검증에 실패했습니다.'
                        }
                        withCredentials([
                            usernamePassword(
                                credentialsId: env.HARBOR_CREDS_ID,
                                usernameVariable: 'HARBOR_USERNAME',
                                passwordVariable: 'HARBOR_PASSWORD'
                            )
                        ]) {
                            sh '''
                                set -eu
                                echo "$HARBOR_PASSWORD" | docker login "$HARBOR_URL" -u "$HARBOR_USERNAME" --password-stdin
                                docker buildx imagetools inspect "$API_IMAGE_REPO:$IMAGE_TAG"
                                docker buildx imagetools inspect "$WEB_IMAGE_REPO:$IMAGE_TAG"
                                docker logout "$HARBOR_URL"
                            '''
                        }
                    }
                }
            }
        }

        stage('Deploy On Onprem') {
            agent { label ONPREM_WATCHTOWER_TRIGGER_AGENT_LABEL }
            when {
                expression { env.DEPLOY_REQUIRED == 'true' }
            }
            stages {
                stage('Trigger Watchtower') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'deploy'
                            env.FAILURE_STAGE = 'Trigger Watchtower'
                            env.FAILURE_REASON = 'Watchtower 배포 트리거 호출에 실패했습니다.'
                        }
                        sh '''
                            set -eu

                            response=$(curl -sS -w "\\n%{http_code}" \
                                -H "Authorization: Bearer $WATCHTOWER_TOKEN" \
                                "$WATCHTOWER_URL/v1/update")

                            http_code=$(echo "$response" | tail -n1)
                            body=$(echo "$response" | sed '$d')

                            if [ "$http_code" -eq 200 ]; then
                                echo "Watchtower update triggered successfully"
                                echo "Response: $body"
                            else
                                echo "Failed to trigger Watchtower update"
                                echo "HTTP Code: $http_code"
                                echo "Response: $body"
                                exit 1
                            fi
                        '''
                    }
                }

                stage('Verify Deployment') {
                    steps {
                        script {
                            env.FAILURE_CATEGORY = 'deploy'
                            env.FAILURE_STAGE = 'Verify Deployment'
                            env.FAILURE_REASON = '배포 후 health check에 실패했습니다.'
                        }
                        sh '''
                            set -eu
                            deadline=$(( $(date +%s) + DEPLOY_TIMEOUT_SECONDS ))

                            while [ "$(date +%s)" -lt "$deadline" ]; do
                                if curl -fsS "$APP_HEALTH_URL" >/tmp/nangman-bluprif-web-health.txt \
                                   && curl -fsS "$API_HEALTH_URL" >/tmp/nangman-bluprif-api-health.txt; then
                                    echo "Deployment verified at $APP_HEALTH_URL and $API_HEALTH_URL"
                                    exit 0
                                fi

                                sleep 5
                            done

                            echo "Deployment verification timed out after ${DEPLOY_TIMEOUT_SECONDS}s"
                            exit 1
                        '''
                    }
                }
            }
        }
    }

    post {
        success {
            mattermostSend(
                color: 'good',
                message: ":tada: 빌드 성공! 배포가 완료되었습니다.\n프로젝트: ${env.JOB_NAME} #${env.BUILD_NUMBER}\n이미지: ${env.API_IMAGE_REPO}:${env.IMAGE_TAG}, ${env.WEB_IMAGE_REPO}:${env.IMAGE_TAG}\n바로가기: ${env.BUILD_URL}"
            )
        }

        failure {
            mattermostSend(
                color: 'danger',
                message: ":rotating_light: 빌드 실패... 로그를 확인해주세요.\n실패 단계: ${env.FAILURE_STAGE}\n사유: ${env.FAILURE_REASON}\n프로젝트: ${env.JOB_NAME} #${env.BUILD_NUMBER}\n바로가기: ${env.BUILD_URL}"
            )
        }

        always {
            echo '빌드 완료. Buildx는 이미지를 직접 푸시하므로 로컬 이미지 정리가 불필요합니다.'
        }
    }
}
