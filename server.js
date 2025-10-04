const express = require('express');
const app = express();
const cors = require('cors');
require('dotenv').config();

const port = process.env.PORT || 5000;
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');

//middleware
app.use(cors());
app.use(express.json());


const uri = "mongodb+srv://ebankingUser:rVnTU0qYXnuNwqPe@cluster0.idnty.mongodb.net/?appName=Cluster0";

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

app.get('/', (req, res) => {
    res.send('restaurant is running');
})


async function run() {
    console.log("mongo is online")
    try {

        const userCollection = client.db('ebankings').collection('users');
        const productCollection = client.db('ebankings').collection('products');
        const accountCollection = client.db('ebankings').collection('accounts')
        const transactionCollection = client.db('ebankings').collection('transactions');
        const requestmoneyCollection = client.db('ebankings').collection('requestmoney');
        const loanCollection = client.db('ebankings').collection('loans');
        const chequebookCollection = client.db('ebankings').collection('chequebooks');


        //chequebook routes
        app.post("/request-chequebook", async (req, res) => {
            const chequebookRequest = req.body;
            const alreadyRequested = await chequebookCollection.findOne({ email: chequebookRequest.email, status: "pending" });
            if (alreadyRequested) {
                return res.send({ message: "Chequebook request already pending" });
            }
            chequebookRequest.status = "pending";
            chequebookRequest.createdAt = new Date();
            const result = await chequebookCollection.insertOne(chequebookRequest);
            res.send(result);
        });
        app.get("/chequebooks/all-requests", async (req, res) => {
            const requests = await chequebookCollection.find().toArray();
            if (requests.length === 0) {
                return res.send({ message: "no requests found" });
            }
            res.send(requests);
        });
        
        app.patch("/chequebook-status/:id", async (req, res) => {
            const id = req.params.id;
            const status = req.body.status;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = {
                $set: {
                    status: status,
                    updatedAt: new Date()
                },
            };
            const result = await chequebookCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        //loan routes
        app.post("/apply-loan", async (req, res) => {
            const loanApplication = req.body;
            loanApplication.status = "pending";
            loanApplication.createdAt = new Date();
            const result = await loanCollection.insertOne(loanApplication);
            res.send(result);
        });

        app.get("/loans/all-loans", async (req, res) => {
            const loans = await loanCollection.find().toArray();
            if(loans.length === 0){
                return res.send({message: "no loans found"});
            }
            res.send(loans);
        });
        app.get("/loans/user-loans/:email", async (req, res) => {
            const email = req.params.email;
            const query = { email: email };
            const loans = await loanCollection.find(query).toArray();
            if(loans.length === 0){
                return res.send({message: "no loans found"});
            }
            res.send(loans);
        });

        app.patch("/loan-status/:id", async (req, res) => {
            const id = req.params.id;
            const status = req.body.status;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = {
                $set: {
                    status: status,
                    updatedAt: new Date()
                },
            };
            const result = await loanCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        //request money routes
        app.post("/request-money", async (req, res) => {
            const request = req.body;
            request.createdAt = new Date();
            const result = await requestmoneyCollection.insertOne(request);
            res.send(result);
        });

        app.get("/all-request-money", async (req, res) => {
            const requests = await requestmoneyCollection.find().toArray();
            if(requests.length === 0){
                return res.send({message: "no requests found"});
            }
            res.send(requests);
        });

        app.patch("/request-money-status/:id", async (req, res) => {
            const id = req.params.id;
            const status = req.body.status;
            const filter = { _id: new ObjectId(id) };
            const updateDoc = {
                $set: {
                    status: status,
                    updatedAt: new Date()
                },
            };
            const result = await requestmoneyCollection.updateOne(filter, updateDoc);
            res.send(result);
        });

        
        //transaction routes
        app.post("/transactions/deposit-money", async (req, res) => {
            try {
                const depositInfo = req.body;
                const { email, amount } = depositInfo;

                const amountNumber = parseFloat(amount);
                if (isNaN(amountNumber) || amountNumber <= 0) {
                    return res.status(400).send({ error: "Invalid amount" });
                }

                await accountCollection.updateOne(
                    { email: "bank@gmail.com" },
                    { $inc: { deposit: -amountNumber } }
                );
                // Update user's deposit
                const result = await accountCollection.updateOne(
                    { email: email },
                    { $inc: { deposit: amountNumber } }
                );

                // Add timestamps
                depositInfo.createdAt = new Date();

                const data={
                    senderAccountNumber: "7182405375",
                    recipientAccountNumber: depositInfo.accountNumber,
                    amount: amountNumber,
                    transactionType: "deposit",
                    description: depositInfo.description || "Cash Deposit",
                    senderEmail: "bank@gmail.com",
                    recipientEmail: email,
                    createdAt: new Date()

                }

                // Save transaction
                const transactionResult = await transactionCollection.insertOne(data);

                res.send({ success: true, updateResult: result, transaction: transactionResult });
            } catch (error) {
                console.error("Error in /transactions/deposit-money:", error);
                res.status(500).send({ error: "Internal server error" });
            }
        });



        app.post("/transactions/send-money", async (req, res) => {
            try {
                const sendInfo = req.body;
                const { recipientEmail, senderEmail, amount } = sendInfo;

                const amountNumber = parseFloat(amount);

                if (isNaN(amountNumber) || amountNumber <= 0) {
                    return res.status(400).send({ error: "Invalid amount" });
                }

                // Get sender account
                const sender = await accountCollection.findOne({ email: senderEmail });
                if (!sender) {
                    return res.status(404).send({ error: "Sender account not found" });
                }

                // Check if sender has enough balance
                if (sender.deposit < amountNumber) {
                    return res.status(400).send({ error: "Insufficient balance" });
                }

                // Get recipient account
                const recipient = await accountCollection.findOne({ email: recipientEmail });
                if (!recipient) {
                    return res.status(404).send({ error: "Recipient account not found" });
                }

                // Update sender's deposit
                await accountCollection.updateOne(
                    { email: senderEmail },
                    { $inc: { deposit: -amountNumber } }
                );

                // Update recipient's deposit
                await accountCollection.updateOne(
                    { email: recipientEmail },
                    { $inc: { deposit: amountNumber } }
                );

                // Add timestamps
                sendInfo.createdAt = new Date();

                // Save transaction
                const result = await transactionCollection.insertOne(sendInfo);

                res.send({ success: true, transaction: result });
            } catch (error) {
                console.error("Error in /transactions/send-money:", error);
                res.status(500).send({ error: "Internal server error" });
            }
        });

        app.post("/transactions/withdraw-money", async (req, res) => {
            try {
                const withdrawInfo = req.body;
                const { email, amount } = withdrawInfo;

                const amountNumber = parseFloat(amount);



                if (isNaN(amountNumber) || amountNumber <= 0) {
                    return res.status(400).send({ error: "Invalid amount" });
                }

                // Get sender account
                const sender = await accountCollection.findOne({ email: email });
                if (!sender) {
                    return res.status(404).send({ error: "withdraw account not found" });
                }

                // Check if sender has enough balance
                if (sender.deposit < amountNumber) {
                    return res.status(400).send({ error: "Insufficient balance" });
                }

                // Get recipient account
                const recipient = await accountCollection.findOne({ email: "bank@gmail.com" });
                if (!recipient) {
                    return res.status(404).send({ error: "bank account not found" });
                }

                // Update sender's deposit
                await accountCollection.updateOne(
                    { email: email },
                    { $inc: { deposit: -amountNumber } }
                );

                // Update recipient's deposit
                await accountCollection.updateOne(
                    { email: "bank@gmail.com" },
                    { $inc: { deposit: amountNumber } }
                );

                // Add timestamps
                // withdrawInfo.createdAt = new Date();
                const data={
                    senderAccountNumber: withdrawInfo.accountNumber,
                    recipientAccountNumber: "7182405375",
                    amount: amountNumber,
                    transactionType: "withdraw",
                    description: withdrawInfo.description || "Cash Withdrawal",
                    senderEmail: email,
                    recipientEmail: "bank@gmail.com",
                    createdAt: new Date()

                }
                // Save transaction
                const result = await transactionCollection.insertOne(data);

                res.send({ success: true, transaction: result });
            } catch (error) {
                console.error("Error in /transactions/withdraw-money:", error);
                res.status(500).send({ error: "Internal server error" });
            }
        });

        app.get("/transactions/all-transactions", async (req, res) => {
            const result = await transactionCollection.find().toArray();
            res.send(result);
        });

        app.get("/transactions/history/:email", async (req, res) => {
            const email = req.params.email;
            const query = {
                $or: [
                    { senderEmail: email },
                    { recipientEmail: email }
                ]
            };
            const result = await transactionCollection.find(query).toArray();
            res.send(result);
        });

        //jwt
        app.post('/jwt', async (req, res) => {
            const user = req.body;
            const token = jwt.sign(user, process.env.ACCESS_TOKEN_SECRET, {
                expiresIn: '24h'
            })
            res.send({ token });
        })

        //verifytoken middleware
        const verifyToken = (req, res, next) => {
            console.log('inside verify token', req.headers.authorization);
            if (!req.headers.authorization) return res.status(401).send({ message: 'forbidden access' });
            const token = req.headers.authorization.split(' ')[1];
            if (!token) {
                return res.status(401).send({ message: 'forbidden access' });
            }
            jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (error, decoded) => {
                if (error) {
                    return res.status(401).send({ message: 'forbidden access' })
                }
                req.decoded = decoded;
                next();
            })
        }

        //verify admin
        const verifyAdmin = async (req, res, next) => {
            const email = req.decoded.email;
            const query = { email: email };
            const user = await userCollection.findOne(query);
            const isAdmin = user?.role === 'admin';
            if (!isAdmin) {
                return res.status(403).send({ message: 'forbidden access' });
            }
            next();
        }

        //check admin 
        app.get('/user/admin/:email',  async (req, res) => {
            const email = req.params.email;
            
            const query = { email: email };
            const user = await userCollection.findOne(query);
            let admin = false;
            if (user?.role === 'admin') {
                admin = true;
            }
            res.send({ admin });
        })



        //create user
        app.post('/users/signup', async (req, res) => {
            const user = req.body;

            const query = { email: user.email }
            const existingUser = await userCollection.findOne(query);
            console.log(existingUser);
            if (existingUser) {
                return res.send({ message: "this user is exist" });
            }

            const newUser = {
                ...user,
                createdAt: new Date(),
                updatedAt: new Date()
            };

            const result = await userCollection.insertOne(newUser);
            res.send(result);
        });

        //get ALlusers 
        app.get('/users/allusers', async (req, res) => {

            const result = await userCollection.find().toArray();
            res.send(result);
        })

        //getuser by email
        app.get("/users/:email", async (req, res) => {
            const email = req.params.email;
            const query = { email };
            const result = await userCollection.findOne(query);
            res.send(result);
        })



        //about products
        //get all products
        app.get("/products/allproducts", async (req, res) => {
            const result = await productCollection.find().toArray();
            res.send(result);
        })


        //about customer account
        app.get("/accounts/allaccounts", async (req, res) => {
            const result = await accountCollection.find().toArray();
            res.send(result);
        })

        app.post("/accounts/createaccount", async (req, res) => {
            const account = req.body;
            const query = { email: account.email }

            // console.log("the query", query);
            const existingAccount = await accountCollection.findOne(query);
            // console.log("exits", existingAccount)
            if (existingAccount) {
                return res.send({ message: "this user is exist" });
            }

            // Function to generate a random 10-digit account number
            const generateAccountNumber = async () => {
                let number;
                let exists = true;
                while (exists) {
                    number = Math.floor(1000000000 + Math.random() * 9000000000).toString();
                    exists = await accountCollection.findOne({ accountNumber: number });
                }
                return number;
            };

            const newAccount = {
                ...account,
                accountNumber: await generateAccountNumber(),
                createdAt: new Date(),
                updatedAt: new Date()
            };
            const result = await accountCollection.insertOne(newAccount);
            console.log(result);
            res.send(result);

        })


        app.get("/accounts/getaccount/:email", async (req, res) => {
            const email = req.params.email;
            const query = { email };
            const Account = await accountCollection.findOne(query);
            if (Account == null) res.send({ status: 404, message: "not found" })
            res.send(Account);
        })

        app.get("/accounts/getaccountbynumber/:accountNumber", async (req, res) => {
            const accountNumber = req.params.accountNumber;
            const query = { accountNumber };
            const account = await accountCollection.findOne(query);
            if (account == null) res.send({ status: 404, message: "not found" });
            res.send(account);
        });



    }
    finally {

    }
}
run().catch(console.dir);

app.listen(port, () => {
    console.log('bank is running on port:' + port)
})