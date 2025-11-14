import { readFileSync } from "fs";
import chai from "chai";
import chaiHttp from "chai-http";
import path from "path";
import { createReadStream } from "fs"; // test image

import {
  server,
  getUsers,
  createTestDb,
  deleteTestDb,
  getImages,
} from "../app.mjs";

const expect = chai.expect;
chai.use(chaiHttp);

describe("Testing usersDB API", () => {
  let agent;
  const currentDirectory = process.cwd();
  const testImagePath = path.resolve("test/testImage.png");
  const username = "testuser"; // just use the variable (fake)
  const password = "pass4testuser!";
  const pageIndex = 0;
  const limit = 10;

  // happens before all tests are run
  before(function () {
    // using an agent savs cookie from one request to the next
    agent = chai.request.agent(server);
    createTestDb();
  });

  // happens after all tests are done
  after(function () {
    deleteTestDb();
    agent.close();
  });

  // test 1: sign up
  it("it should signup a user", function (done) {
    agent
      .post("/api/signUp/")
      .send({ username: username, password: password })
      .end(function (err, res) {
        expect(res).to.have.status(200);
        getUsers(function (err, users) {
          if (err) return done(err);
          expect(users).to.have.length(1);
          expect(users[0]).to.have.property("_id", username);
          done();
        });
      });
  });

  // test 2: sign in
  it("it should sign in a user", function (done) {
    agent
      .post("/api/signIn/")
      .send({ username: username, password: password })
      .end(function (err, res) {
        expect(res).to.have.status(200);
        done();
      });
  });

  // test 3: get current user
  it("it should get current user", function (done) {
    agent.get("/api/me/").end(function (err, res) {
      expect(res).to.have.status(200);
      expect(res.body).to.have.property("username", username);
      done();
    });
  });

  // test 4: get galleries
  it("it should get galleries", function (done) {
    // 模仿真实情况，有page和limit在api的query里
    agent.get(`/api/galleries?page=${pageIndex}&limit=${limit}`).end(function (err, res) {
      expect(res).to.have.status(200);
      expect(res.body.galleries).to.be.an("array");
      expect(res.body.galleries).to.have.length(1);
      expect(res.body.galleries[0]).to.have.property("username", username);
      expect(res.body.totalPages).to.equal(1);
      done();
    });
  });

  // test 5: upload image to gallery
  it("it should upload an image to the gallery", function (done) {
    agent
      .post(`/api/gallery/${username}/images`)
      .field("imageTitle", "animal image")
      .attach("file", createReadStream(testImagePath), "testImage.png").end(function (err, res) {
        expect(res).to.have.status(200);
        expect(res.body).to.have.property("title", "animal image");
        expect(res.body).to.have.property("author", username);
        expect(res.body).to.have.property("mimetype").that.includes("png");
        getImages(function (err, images) {
          if (err) return done(err);
          expect(images).to.have.length(1);
          expect(images[0]).to.have.property("title", "animal image");
          expect(images[0]).to.have.property("author", username);
          done();
        });
      });
  });

  // test 6: post comment to image
  it("it should post a comment to the image", function (done) {
    getImages(function (err, images) {
      if (err) return done(err);
      const imageId = images[0]._id;
      agent
        .post(`/api/images/${imageId}/comments/`)
        .send({ text: "I like sushi." })
        .end(function (err, res) {
          expect(res).to.have.status(200);
          expect(res.body).to.have.property("text", "I like sushi.");
          expect(res.body).to.have.property("username", username);
          done();
        });
    });
  });

  // test 7: delete comment from image
  it("it should delete a comment from the image", function (done) {
    getImages(function (err, images) {
      if (err) return done(err);
      const imageId = images[0]._id;
      agent
        .post(`/api/images/${imageId}/comments/`)
        .send({ text: "I like salmon." })
        .end(function (err, res) {
          if (err) return done(err);
          const commentId = res.body._id;
          agent
            .delete(`/api/comments/${commentId}`)
            .end(function (err, res) {
              expect(res).to.have.status(200);
              done();
            });
        });
    });
  });

  // test 8: get comments for an image
  it("it should get comments for an image", function (done) {
    getImages(function (err, images) {
      if (err) return done(err);
      const imageId = images[0]._id;
      agent
        .get(`/api/images/${imageId}/comments/`)
        .end(function (err, res) {
          expect(res).to.have.status(200);
          expect(res.body.comments).to.have.length(1); // only "I like sushi." left"
          expect(res.body.comments[0]).to.have.property("text", "I like sushi.");
          done();
        });
    });
  });

  // test 9: delete image from gallery
  it("it should delete an image from the gallery", function (done) {
    getImages(function (err, images) {
      if (err) return done(err);
      const imageId = images[0]._id;
      agent
        .delete(`/api/images/${imageId}/`)
        .end(function (err, res) {
          expect(res).to.have.status(200);
          getImages(function (err, imagesAfterDeletion) {
            if (err) return done(err);
            expect(imagesAfterDeletion).to.have.length(0);
            done();
          });
        });
    });
  });

  // test 10: sign out
  it("it should sign out a user", function (done) {
    agent.post("/api/signOut/").end(function (err, res) {
      expect(res).to.have.status(200);
      done();
    });
  });

// ********* The rest of the tests should fail since signed out *********

  // test 11: access galleries list after sign out (should fail)
  it("it should not be able to access galleries after sign out", function (done) {
    agent.get("/api/galleries").end(function (err, res) {
      expect(res).to.have.status(401);
      done();
    });
  });

  // test 12: get images for a user gallery after sign out (should fail)
  it("it should not be able to access user gallery after sign out", function (done) {
    agent.get(`/api/gallery/${username}/images?page=${pageIndex}&limit=${limit}`).end(function (err, res) {
      expect(res).to.have.status(401);
      done();
    });
  });

});