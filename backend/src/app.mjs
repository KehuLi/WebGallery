import { rmSync } from "fs";
import { compare, genSalt, hash } from "bcrypt";
import express from "express";
import session from "express-session";
import Datastore from "@seald-io/nedb";
import { createServer } from "http";
import multer from "multer";
import path from "path";
import validator from "validator";
import dotenv from 'dotenv';
dotenv.config();


const upload = multer({ dest: "uploads" });
const PORT = 3000;
const app = express();
app.set('trust proxy', 1);

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: {
      httpOnly: true,

      secure: process.env.NODE_ENV === "prod",
      sameSite: "strict",
    },
  })
);


app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(function (req, res, next) {
  console.log("HTTP request", req.method, req.url, req.body);
  next();
});

const checkUsername = function(req, res, next) {
    if (!validator.isAlphanumeric(req.body.username)) return res.status(400).end("bad input");
    if (!validator.isLength(req.body.username, { min: 1, max: 20 })) return res.status(400).end("Username length must be 1-20 characters.");
    next();
};

const checkPassword = function(req, res, next) {
    if (!validator.isLength(req.body.password, { min: 8, max: 30 })) return res.status(400).end("Password length must be 8-30 characters.");
    const score = validator.isStrongPassword(req.body.password, {returnScore: true});
    if (score < 40) return res.status(400).end("Password is not strong enough. \nPassword score: " + `${score}.` +
      "\nPlease include at least 1 lowercase letter, 1 uppercase letter, 1 number, and 1 symbol.");
    next();
};

const sanitizeImageTitle = function(req, res, next) {
    req.body.imageTitle = validator.escape(req.body.imageTitle);
    next();
}


const sanitizeText = function(req, res, next) {
    req.body.text = validator.escape(req.body.text);
    next();
}


let imagesDB = new Datastore({
  filename: "db/images.db",
  autoload: true,
  timestampData: true,
});
let commentsDB = new Datastore({
  filename: "db/comments.db",
  autoload: true,
  timestampData: true,
});
let usersDB = new Datastore({
  filename: "db/users.db",
  autoload: true,
  timestampData: true,
});


function sanitize(str) {
  return String(str || "").replace(/[<>]/g, "");
}


function hashPasswordPlain(password, hashCallBack) {
  genSalt(10, function (err, salt) {
    if (err) return hashCallBack(err);
    hash(password, salt, hashCallBack);
  });
}


function requireAuth(req, res, next) {
  if (req.session && req.session.username) {
    next();
  } else {
    res.status(401).json({ error: "Authentication required" });
  }
}


app.get("/api/me", function (req, res) {
  res.json({ username: req.session && req.session.username
    ? req.session.username
    : null });
});


app.post("/api/signUp", checkUsername, checkPassword, function (req, res, next) {
  const { username, password } = req.body;
  usersDB.findOne({ _id: username }, function (err, user) {
    if (err) return res.status(500).end(err);
    if (user)
      return res.status(409).json({ error: "Username " + username + " already exist." });
    hashPasswordPlain(password, function (err, hashed) {
      if (err) return res.status(500).end(err);

      usersDB.insert(
        { _id: username, password: hashed },
        function (err, newUser) {
          if (err)
            return res.status(500).end(err);

          req.session.username = newUser._id;
          return res.json({ username: newUser._id });
      });
    });
  });
});


app.post("/api/signIn", checkUsername, function (req, res) {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).end("Username and password required!");
  }
  usersDB.findOne({ _id: username }, function (err, user) {
    if (err) return res.status(500).end(err);
    if (!user)
      return res.status(401).end("Username not found" );
    compare(password, user.password, function (err, valid) {
      if (err) return res.status(500).end(err);
      if (!valid) return res.status(401).end("Invalid credentials");

      req.session.username = user._id;
      return res.json({ username: user._id });
    });
  });
});


app.post("/api/signOut", requireAuth, function (req, res) {
  req.session.destroy(function (err) {
    if (err) return res.status(500).end(err.message);
    res.json({ message: "Logged out" });
  });
});


app.post("/api/gallery/:username/images", requireAuth, upload.single("file"), sanitizeImageTitle, function (req, res, next) {
  const galleryOwner = req.params.username;
  if (req.session.username !== galleryOwner) {
    return res
      .status(403)
        .json({ error: "Only gallery owner can upload images" });
    }
    imagesDB.insert(
      {
        title: req.body.imageTitle,
        author: galleryOwner,
        mimetype: req.file.mimetype,
        path: req.file.path,
        date: req.body.date,
      },
      function (err, newImage) {
        if (err) return res.status(500).end(err);
        res.json(newImage);
      }
    );
  }
);


app.get("/api/galleries", requireAuth, function (req, res) {
  const pageIndex = Math.max(0, parseInt(req.query.page) || 0);
  const limit = Math.max(1, Math.min(10, parseInt(req.query.limit) || 10));
  usersDB.count({}, function (err, totalCount) {
    if (err) return res.status(500).json({ error: "Database error" });
    usersDB
      .find({})
      .sort({ _id: 1 })
      .skip(pageIndex * limit)
      .limit(limit)
      .exec(function (err, users) {
        if (err) return res.status(500).json({ error: "Database error" });

        const galleries = users.map((user) => ({
          username: sanitize(user._id),
        }));
        res.json({
          galleries,
          pageIndex,
          totalPages: Math.ceil(totalCount / limit),
          totalCount,
        });
      });
  });
});


app.delete("/api/images/:id", requireAuth, function (req, res, next) {
  const imageId = req.params.id;
  imagesDB.findOne({ _id: imageId }, function (err, image) {
    if (err) return res.status(500).end(err.message);
    if (!image) return res.status(404).end("Image not found");

    if (req.session.username !== image.author) {
      return res
        .status(403)
        .json({ error: "Only gallery owner can delete images" });
    }
    try {
      rmSync(image.path, { force: true });
    } catch (e) {

    }
    imagesDB.remove({ _id: imageId }, {}, function (err) {
      if (err) return res.status(500).end(err.message);
      commentsDB.remove(
        { imageId: imageId },
        { multi: true },
        function (err, numRemoved) {
          if (err) return res.status(500).end(err.message);
          res.json({ deleted: image, deletedComments: numRemoved });
        }
      );
    });
  });
});


app.get("/api/gallery/:username/images", requireAuth, function (req, res, next) {
  const galleryOwner = req.params.username;
  const imageIndex = parseInt(req.query.imageIndex) || 0;
  const limit = parseInt(req.query.limit) || 1;
  imagesDB
    .find({ author: galleryOwner })
    .sort({ date: -1 })
    .skip(imageIndex * limit)
    .limit(limit)
    .exec(function (err, images) {
      if (err) return res.status(500).json({ error: err.message });

      usersDB.findOne({ _id: galleryOwner }, function (err, user) {
        if (err) return res.status(500).json({ error: err.message });
        imagesDB.count({ author: galleryOwner }, function (err, imageCount) {
          if (err)
            return res.status(500).json({ error: err.message });
          res.json({
            images,
            author_info: user
              ? { username: galleryOwner }
              : { username: null },
            totalImageIndex: imageCount - 1,
          });
        });
      });
    });
});


app.post("/api/images/:id/comments", requireAuth, sanitizeText,function (req, res, next) {
  const imageId = req.params.id;
  imagesDB.findOne({ _id: imageId }, function (err, image) {
    if (err) return res.status(500).end(err.message);
    if (!image) return res.status(404).end("Image not found");
    commentsDB.insert(
      {
        imageId: imageId,
        username: req.session.username,
        text: req.body.text,
        date: new Date(),
      },
      function (err, newComment) {
        if (err) return res.status(500).end(err.message);
        res.json(newComment);
      }
    );
  });
});


app.get("/api/images/:id/", requireAuth, function (req, res, next) {
  const imageId = req.params.id;
  imagesDB.findOne({ _id: imageId }, function (err, image) {
    if (err) return res.status(500).end(err.message);
    if (!image) return res.status(404).end("Image not found");
    res.setHeader("Content-Type", image.mimetype);
    res.sendFile(path.resolve(image.path));
  });
});


app.get("/api/images/:id/comments/", requireAuth, function (req, res, next) {
  const imageId = req.params.id;
  const page = parseInt(req.query.page) || 0;
  const limit = parseInt(req.query.limit) || 10;
  imagesDB.findOne({ _id: imageId }, function (err, image) {
    if (err) return res.status(500).end(err.message);
    if (!image) return res.status(404).end("Image not found");


    commentsDB.count({ imageId: imageId }, function (err, totalCount) {
      if (err) return res.status(500).json({ error: err.message });



      const totalPages = Math.ceil( totalCount / limit );
      const sanitizedPage = totalPages === 0 ? 0 : Math.min(Math.max(page, 0), totalPages - 1);

      commentsDB
        .find({ imageId: imageId })
        .sort({ date: -1 })
        .skip(sanitizedPage * limit)
        .limit(limit)
        .exec(function (err, comments) {
          if (err) return res.status(500).json({ error: err.message });

          const formatted = comments.map((comment) => ({
            username: comment.username,
            text: comment.text || "",
            _id: comment._id,
            date: comment.date
              ? new Date(comment.date).toLocaleString()
              : "Unknown",
          }));

          res.json({
            comments: formatted,
            page: sanitizedPage,
            totalPages: totalPages,
          totalComments: totalCount
          });
        });
    });
  });
});


app.delete("/api/comments/:commentId", requireAuth, function (req, res, next) {
    const commentId = req.params.commentId;

    commentsDB.findOne({ _id: commentId }, function (err, comment) {
      if (err) return res.status(500).end(err.message);
      if (!comment) return res.status(404).end("Comment not found");

      const isCommentOwner = comment.username === req.session.username;

      imagesDB.findOne({ _id: comment.imageId }, function (err, image) {
        if (err) return res.status(500).end(err.message);
        if (!image) return res.status(404).end("Image not found");
        const isGalleryOwner = image.author === req.session.username;
        if (!isCommentOwner && !isGalleryOwner) {
          return res
            .status(403)
            .json({ error: "Not authorized to delete this comment" });
        }
        commentsDB.remove({ _id: commentId }, {}, function (err) {
          if (err) return res.status(500).end(err.message);
          res.json({ deleted: comment });
        });
      });
    });
  }
);



if (process.env.NODE_ENV=="dev") app.use(express.static('../../frontend/src'));
export const server = createServer(app).listen(PORT, function (err) {
  if (err) console.log(err);
  else console.log("HTTP server on http://localhost:%s", PORT);
});


export function deleteTestDb(db) {
  rmSync("testdb", { recursive: true, force: true });
}


export function createTestDb(db) {
  usersDB = new Datastore({
    filename: "testdb/users.db",
    autoload: true,
  });
  commentsDB = new Datastore({
    filename: "testdb/comments.db",
    autoload: true,
  });
  imagesDB = new Datastore({
    filename: "testdb/images.db",
    autoload: true,
  });
}


export function getUsers(callback) {
  return usersDB
    .find({})
    .sort({ date: -1 })
    .exec(function (err, users) {
      if (err) return callback(err, null);
      return callback(err, users.reverse());
    });
}

export function getImages(callback) {
  return imagesDB
    .find({})
    .sort({ date: -1 })
    .exec(function (err, images) {
      if (err) return callback(err, null);
      return callback(err, images.reverse());
    });
}

export function getComments(callback) {
  return commentsDB
    .find({})
    .sort({ date: -1 })
    .exec(function (err, comments) {
      if (err) return callback(err, null);
      return callback(err, comments.reverse());
    });
}
