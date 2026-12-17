import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('reports ok status on the root and health routes', () => {
    expect(appController.getRoot()).toMatchObject({ status: 'ok' });
    expect(appController.getHealth()).toMatchObject({ status: 'ok' });
  });
});
