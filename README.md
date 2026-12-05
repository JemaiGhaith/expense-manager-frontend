# CoralioMaster

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.1.0.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.


🚀 Quick Start
Prerequisites
Node.js 16+ and npm 8+

Java 11+ (for Keycloak) or Docker

Angular CLI 21+

Installation
Clone and install dependencies

bash
git clone <repository-url>
cd coralio-master
npm install
Set up Keycloak (see Keycloak Configuration section)

Start the development server

bash
ng serve
Open your browser
Navigate to http://localhost:4200

🔐 Keycloak Configuration
📋 Prerequisites
Java 11+ (for running Keycloak locally)

Node.js 16+ and npm (for Angular)

Docker (optional, for containerized setup)

🚀 Quick Start
Option 1: Using Docker (Recommended)
bash
docker run -d \
  --name keycloak \
  -p 8090:8080 \
  -e KEYCLOAK_ADMIN=admin \
  -e KEYCLOAK_ADMIN_PASSWORD=admin \
  quay.io/keycloak/keycloak:latest \
  start-dev
Access Keycloak Admin Console:

URL: http://localhost:8090

Username: admin

Password: admin

Option 2: Local Installation
Download Keycloak:

bash
# Download from https://www.keycloak.org/downloads
wget https://github.com/keycloak/keycloak/releases/download/25.0.0/keycloak-25.0.0.zip
unzip keycloak-25.0.0.zip
cd keycloak-25.0.0/bin
Start Keycloak:

bash
# On Linux/Mac
./kc.sh start-dev

# On Windows
bin/kc.bat start-dev --http-port=8090
Access Keycloak Admin Console:

URL: http://localhost:8080

Create admin user when prompted

🔧 Keycloak Configuration
Step 1: Create a Realm
Log in to Keycloak Admin Console (http://localhost:8090)

Click on the dropdown in the top-left corner

Select "Create realm"

Enter:

Realm name: coral-io_realm

Click "Create"

Step 2: Create a Client
In your realm, go to Clients → Create client

Basic configuration:

Client type: OpenID Connect

Client ID: expense-app

Click "Next"

Capability config:

Enable: Client authentication

Enable: Authorization

Click "Save"

Client settings:

Access Type: public (for development) or confidential (for production)

Valid redirect URIs:

text
http://localhost:4200/*
http://localhost:4200
http://localhost:4200/silent-check-sso.html
Web origins: +

Admin URL: http://localhost:4200

Click "Save"

Step 3: Configure Roles
Go to Realm roles → Create role

Create these roles:

ADMIN - For administrators

EMPLOYEE - For regular employees

MANAGER - For managers

Step 4: Create Users
Go to Users → Add user

User 1 - Admin:

Username: admin

Email: admin@example.com

Enable: Email Verified

Click "Create"

Set password:

Go to Credentials tab

Set password: admin123

Turn OFF "Temporary"

Click "Reset Password"

Assign roles:

Go to Role mapping tab

Assign: ADMIN role

Assign: default-roles-coral-io_realm

Create User 2 - Regular user:

Repeat steps 2-4 with:

Username: user

Password: user123

Assign: EMPLOYEE role

Create User 3 - Regular user:

Repeat steps 2-4 with:

Username: manager

Password: manager123

Assign: MANAGER role



⚙️ Application Configuration
Angular Environment Variables
Create src/environments/environment.ts:

typescript
export const environment = {
  production: false,
  keycloak: {
    url: 'http://localhost:8090',
    realm: 'coral-io_realm',
    clientId: 'expense-app',
    redirectUri: 'http://localhost:4200'
  }
};
Keycloak Provider Configuration
The application uses this Keycloak configuration:

typescript
export const provideKeycloakAngular = () =>
  provideKeycloak({
    config: {
      url: 'http://localhost:8090',
      realm: 'coral-io_realm',
      clientId: 'expense-app'
    },
    initOptions: {
      onLoad: 'check-sso',
      silentCheckSsoRedirectUri: window.location.origin + '/silent-check-sso.html',
      checkLoginIframe: false,
      enableLogging: true
    }
  });
📁 Required Files
1. silent-check-sso.html
Create this file in your Angular assets folder (src/assets/silent-check-sso.html):

html
<!DOCTYPE html>
<html>
  <head>
    <title>Silent Check SSO</title>
    <meta charset="utf-8">
    <script>
      parent.postMessage(location.href, location.origin);
    </script>
  </head>
  <body>
    <!-- Silent SSO check in progress -->
  </body>
</html>
2. Angular Configuration
Update angular.json:

json
{
  "projects": {
    "your-app": {
      "architect": {
        "build": {
          "options": {
            "assets": [
              "src/favicon.ico",
              "src/assets",
              {
                "glob": "silent-check-sso.html",
                "input": "src/assets",
                "output": "/"
              }
            ]
          }
        }
      }
    }
  }
}
🔐 Role-Based Access Control
The application uses these role mappings:

Route	Required Role	Description
/add-note	USER	Regular users can add notes
/dashboard	ADMIN	Admin dashboard access
/	None	Public home page
🚀 Running the Application
Start Keycloak:

bash
# Docker
docker start keycloak

# OR Local
./kc.bat start-dev --http-port=8090
Start Angular development server:

bash
ng serve
Access the application:

App: http://localhost:4200

Keycloak Admin: http://localhost:8090

🔄 Testing Authentication
Test Users
Username	Password	Role	Access
admin	admin123	ADMIN	Dashboard & Add Note
user	user123	USER	Add Note only
Test Flow
Navigate to http://localhost:4200

Click "Login"

Enter credentials:

For admin: admin / admin123

For user: user / user123


For manager: manager / manager123

You'll be redirected based on your role:

Admin → /dashboard

User → /add-note

Manager → /manger-board

⚠️ Troubleshooting
Common Issues
"Invalid redirect URI" error

Check Keycloak client configuration

Ensure redirect URI matches exactly

CORS errors

Add http://localhost:4200 to Web Origins in Keycloak client

Use + to allow all origins (development only)

Silent SSO not working

Verify silent-check-sso.html is in the correct location

Check browser console for errors

Roles not appearing

Ensure roles are assigned to users in Keycloak

Check token content in browser DevTools

Debug Commands
bash
# Check Keycloak logs
docker logs keycloak

# Reset Keycloak (Docker)
docker rm -f keycloak
docker run ... # restart with above command

# Clear browser data
# Clear cookies, localStorage, and sessionStorage for localhost
🔒 Production Configuration
For production, update:

Keycloak Client:

Change Access Type to confidential

Add production redirect URIs

Configure proper Web Origins

Environment Variables:

typescript
export const environment = {
  production: true,
  keycloak: {
    url: 'https://keycloak.yourdomain.com',
    realm: 'production-realm',
    clientId: 'expense-app-prod'
  }
};
Security:

Enable HTTPS

Configure proper CORS

Set appropriate token lifetimes

📚 Additional Resources
Keycloak Documentation

Keycloak Angular Documentation

OAuth 2.0/OIDC Basics

Angular Security Best Practices

🆘 Support
If you encounter issues:

Check the browser console (F12)

Check Keycloak server logs

Verify all configuration steps

Clear browser cache and cookies

For additional help, refer to the application's documentation or contact the development team.

🛠️ Development
This project was generated using Angular CLI version 21.1.0.

Development server
To start a local development server, run:

bash
ng serve
Once the server is running, open your browser and navigate to http://localhost:4200/. The application will automatically reload whenever you modify any of the source files.

Code scaffolding
Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

bash
ng generate component component-name
For a complete list of available schematics (such as components, directives, or pipes), run:

bash
ng generate --help
Building
To build the project run:

bash
ng build
This will compile your project and store the build artifacts in the dist/ directory. By default, the production build optimizes your application for performance and speed.

Running unit tests
To execute unit tests with the Vitest test runner, use the following command:

bash
ng test
Running end-to-end tests
For end-to-end (e2e) testing, run:

bash
ng e2e
Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

Additional Resources
For more information on using the Angular CLI, including detailed command references, visit the Angular CLI Overview and Command Reference page.

🤝 Contributing
Fork the repository

Create a feature branch

Commit your changes

Push to the branch

Open a Pull Request

📄 License
This project is licensed under the MIT License - see the LICENSE file for details.

🙏 Acknowledgments
Keycloak for authentication

Angular framework

Keycloak Angular library

<div align="center"> Made with ❤️ by the Development Team </div>